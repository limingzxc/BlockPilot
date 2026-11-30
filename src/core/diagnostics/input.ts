import { existsSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'

import { BlockPilotError } from '../errors.js'

/**
 * 诊断输入的唯一守卫。
 *
 * `diag` 把日志内容交给模型，MCP 与 DSH 都接受外部传入的路径——不设边界时，
 * 一次提示注入就能让它读任意 `.log` / `.txt` 并把内容回给模型。边界有三条：
 *
 * 1. 只看日志与崩溃报告（扩展名）
 * 2. 单份日志有大小上限（默认 20 MB，`readFileSync` 之前先看 stat）
 * 3. 配置了允许目录时，路径（**解析符号链接之后**）必须在其中
 *
 * 第三条必须用 realpath：`allowedRoots` 里放一个指向 `C:\Users` 的符号链接，
 * 字面路径比较是看不出来的。
 */
export const MAX_LOG_BYTES = 20 * 1024 * 1024

export interface ReadInputOptions {
  /** 允许读取的根目录。不传或为空表示不额外收紧（仍然有扩展名与大小限制）。 */
  readonly allowedRoots?: readonly string[]
  /** 单份日志上限，默认 {@link MAX_LOG_BYTES}。 */
  readonly maxBytes?: number
}

/** 解析真实路径；路径还不存在时解析父目录，交给调用方给出「找不到」。 */
function realPath(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    try {
      // 还不存在的路径（预检目标、将来要写的文件）也要走父目录的 realpath，
      // 否则父目录是符号链接时，允许目录判断会误判
      return join(realpathSync.native(dirname(path)), basename(path))
    } catch {
      return resolve(path)
    }
  }
}

/** Windows 文件系统不区分大小写，比较前统一折叠。 */
function fold(path: string): string {
  return process.platform === 'win32' ? path.toLowerCase() : path
}

function isInside(target: string, root: string): boolean {
  const rel = relative(fold(realPath(root)), fold(realPath(target)))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * 允许目录检查。返回解析后的字面路径（保留调用方给的相对写法转成绝对路径）。
 *
 * 单独导出是给别的读工具复用：预检目标（.mrpack / 实例目录）也要同一条边界，
 * 不要各自再写一份前缀比较。
 */
export function assertInsideAllowedRoots(target: string, allowedRoots?: readonly string[]): string {
  const resolved = resolve(target)
  if (allowedRoots === undefined || allowedRoots.length === 0) return resolved

  if (allowedRoots.some((root) => isInside(resolved, root))) return resolved

  throw new BlockPilotError('PATH_OUTSIDE_ALLOWED_ROOTS', `${resolved} 不在允许读取的目录内`, {
    hint: `允许的根目录：${allowedRoots.join('、')}`,
  })
}

/** 日志 / 崩溃报告：.log 或 .txt，存在、是文件、不超过上限、在允许目录内。 */
export function assertLogFile(logPath: string, opts: ReadInputOptions = {}): string {
  const resolved = assertInsideAllowedRoots(logPath, opts.allowedRoots)

  if (!existsSync(resolved)) {
    throw new BlockPilotError('LOG_NOT_FOUND', `找不到日志：${resolved}`, {
      hint: '先跑一次 run',
    })
  }
  const stat = statSync(resolved)
  if (!stat.isFile()) {
    throw new BlockPilotError('BAD_LOG', `日志路径不是文件：${resolved}`)
  }

  const ext = extname(resolved).toLowerCase()
  if (ext !== '.log' && ext !== '.txt') {
    throw new BlockPilotError('BAD_LOG', `logPath 必须是 .log 或 .txt 文件（收到 ${resolved}）`, {
      hint: '只接受 Minecraft 日志与 crash-report',
    })
  }

  const maxBytes = opts.maxBytes ?? MAX_LOG_BYTES
  if (stat.size > maxBytes) {
    throw new BlockPilotError(
      'LOG_TOO_LARGE',
      `日志超过 ${Math.round(maxBytes / 1024 / 1024)} MB：${resolved}`,
      { hint: '先截取崩溃附近的内容，或直接看 latest.log' },
    )
  }
  return resolved
}

/** mods 目录：存在、是目录、在允许目录内。 */
export function assertModsDir(modsDir: string, opts: ReadInputOptions = {}): string {
  const resolved = assertInsideAllowedRoots(modsDir, opts.allowedRoots)

  if (!existsSync(resolved)) {
    throw new BlockPilotError('MODS_DIR_NOT_FOUND', `找不到 mods 目录：${resolved}`, {
      hint: '传实例下的 mods/ 目录，或省略让工具按日志位置推断',
    })
  }
  if (!statSync(resolved).isDirectory()) {
    throw new BlockPilotError('BAD_MODS_DIR', `mods 路径不是目录：${resolved}`)
  }
  return resolved
}
