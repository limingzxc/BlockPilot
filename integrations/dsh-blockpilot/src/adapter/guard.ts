import { existsSync, statSync } from 'node:fs'
import { extname, isAbsolute, relative, resolve } from 'node:path'
import {
  assertInsideAllowedRoots,
  assertLogFile as assertLogInput,
  assertModsDir as assertModsInput,
  MAX_LOG_BYTES as CORE_MAX_LOG_BYTES,
  isBlockPilotError,
} from 'blockpilot'
import { BlockPilotToolError } from './errors.js'

/**
 * 读输入的边界只有一处：core 的 `diagnostics/input.ts`。
 *
 * 这里只做错误类型翻译——工具层要 `HarnessError`（带 code / hint），core 不能
 * 依赖 DSH。扩展名、20 MB 上限、allowedRoots、符号链接解析都在 core 里，
 * 改规则不要改这份文件。
 */
export const MAX_LOG_BYTES = CORE_MAX_LOG_BYTES

function asToolError(err: unknown): unknown {
  if (!isBlockPilotError(err)) return err
  return new BlockPilotToolError(err.code, err.message, err.hint)
}

function isInside(target: string, root: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** 读工具的可选收紧：配置了 allowedRoots 就只允许这些目录下的路径。 */
export function assertInsideAny(target: string, roots: readonly string[] | undefined): void {
  try {
    assertInsideAllowedRoots(target, roots)
  } catch (err) {
    throw asToolError(err)
  }
}

/** 写工具只允许写到实例根目录下。 */
export function assertInsideRoot(target: string, root: string): void {
  if (isInside(target, root)) return
  throw new BlockPilotToolError(
    'PATH_OUTSIDE_ROOT',
    `${target} 不在游戏根目录 ${root} 内`,
    '写操作只允许在 root 下执行',
  )
}

/** 预检目标：实例目录，或 .mrpack / CurseForge .zip。 */
export function assertReadableTarget(target: string, allowedRoots?: readonly string[]): string {
  const resolved = resolve(target)
  assertInsideAny(resolved, allowedRoots)

  if (!existsSync(resolved)) {
    throw new BlockPilotToolError('TARGET_NOT_FOUND', `找不到目标：${resolved}`)
  }
  const stat = statSync(resolved)
  if (stat.isDirectory()) return resolved
  if (!stat.isFile()) {
    throw new BlockPilotToolError('BAD_TARGET', `目标不是文件或目录：${resolved}`)
  }

  const ext = extname(resolved).toLowerCase()
  if (ext !== '.mrpack' && ext !== '.zip') {
    throw new BlockPilotToolError(
      'BAD_TARGET',
      `只支持 .mrpack 或 CurseForge .zip：${resolved}`,
      '实例目录也可以直接传',
    )
  }
  return resolved
}

/** 诊断输入：.log / .txt，且不超过 20 MB。 */
export function assertLogFile(logPath: string, allowedRoots?: readonly string[]): string {
  try {
    return assertLogInput(logPath, { allowedRoots })
  } catch (err) {
    throw asToolError(err)
  }
}

/** 诊断归因用的 mods 目录。显式传入时必须存在、是目录且在 allowedRoots 内。 */
export function assertModsDir(modsDir: string, allowedRoots?: readonly string[]): string {
  try {
    return assertModsInput(modsDir, { allowedRoots })
  } catch (err) {
    throw asToolError(err)
  }
}
