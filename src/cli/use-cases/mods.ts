/**
 * 模组用例：layout → mods 目录 的唯一读取与写入点。
 *
 * 启停是写盘操作，但只改名、不动内容；命令层不关心 `.disabled` 的细节。
 */

import { scanModsDir, setModsEnabled } from '../../core/instance/mods.js'
import type { CommandContext } from '../command/context.js'

export type { ModsDirScan, ModToggleResult } from '../../core/instance/mods.js'

/** 列出当前实例的 mods 目录，按启用状态分组。 */
export function instanceMods(ctx: CommandContext): ReturnType<typeof scanModsDir> {
  return scanModsDir(ctx.layout.gameDir)
}

/** 批量启停。名字可以是文件名或 modId。 */
export function toggleInstanceMods(
  ctx: CommandContext,
  names: readonly string[],
  enabled: boolean,
): ReturnType<typeof setModsEnabled> {
  return setModsEnabled(ctx.layout.gameDir, names, enabled)
}
