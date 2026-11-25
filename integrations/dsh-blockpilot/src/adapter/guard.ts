import { existsSync, statSync } from 'node:fs'
import { extname, isAbsolute, relative, resolve } from 'node:path'
import { BlockPilotToolError } from './errors.js'

/** 单份日志的上限。超过这个大小基本不是「读日志」，而是把工具当文件读取器。 */
export const MAX_LOG_BYTES = 20 * 1024 * 1024

function isInside(target: string, root: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** 读工具的可选收紧：配置了 allowedRoots 就只允许这些目录下的路径。 */
export function assertInsideAny(target: string, roots: readonly string[] | undefined): void {
  if (roots === undefined || roots.length === 0) return
  if (roots.some((root) => isInside(target, root))) return
  throw new BlockPilotToolError(
    'PATH_OUTSIDE_ALLOWED_ROOTS',
    `${target} 不在 allowedRoots 内`,
    `允许的根目录：${roots.join('、')}`,
  )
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
  const resolved = resolve(logPath)
  assertInsideAny(resolved, allowedRoots)

  if (!existsSync(resolved)) {
    throw new BlockPilotToolError('LOG_NOT_FOUND', `找不到日志：${resolved}`)
  }
  const stat = statSync(resolved)
  if (!stat.isFile()) {
    throw new BlockPilotToolError('BAD_LOG', `日志路径不是文件：${resolved}`)
  }

  const ext = extname(resolved).toLowerCase()
  if (ext !== '.log' && ext !== '.txt') {
    throw new BlockPilotToolError(
      'BAD_LOG',
      `logPath 必须是 .log 或 .txt 文件（收到 ${resolved}）`,
      '只接受 Minecraft 日志与 crash-report',
    )
  }
  if (stat.size > MAX_LOG_BYTES) {
    throw new BlockPilotToolError(
      'LOG_TOO_LARGE',
      `日志超过 ${Math.round(MAX_LOG_BYTES / 1024 / 1024)} MB：${resolved}`,
      '先截取崩溃附近的内容，或直接看 latest.log',
    )
  }
  return resolved
}

/** 目录存在性检查，用于 modsDir / gameDir 这类输入。 */
export function assertDirectory(dir: string, code: string, message: string): string {
  const resolved = resolve(dir)
  if (!existsSync(resolved)) {
    throw new BlockPilotToolError(code, message)
  }
  if (!statSync(resolved).isDirectory()) {
    throw new BlockPilotToolError(code, `${message}（不是目录）`)
  }
  return resolved
}
