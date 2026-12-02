/**
 * 「实例目录在哪」的唯一入口。
 *
 * 两个地方要用：`delete` 要确认自己删的是实例，`clone` 要确认源目录在
 * `<root>/instances/` 下面。判断写在两处迟早有一处松掉，而这正是
 * 「删错了没有 undo」的那类操作。
 */
import { existsSync } from 'node:fs'
import { resolve, sep } from 'node:path'

import { BlockPilotError } from '../errors.js'
import { resolveLayout } from '../layout.js'

/**
 * 解析实例目录并确认它确实在 `<root>/instances/` 下面。
 *
 * `resolveLayout` 已经拒了 `..`、盘符与分隔符；这里再按最终路径比一次前缀——
 * 两道判断不嫌多，符号链接与平台差异都可能在第一道之后改变结果。
 */
export function resolveInstanceDir(root: string, id: string): string {
  const layout = resolveLayout(root, id)
  const dir = resolve(layout.gameDir)
  const base = resolve(root, 'instances')
  if (dir !== base && !dir.startsWith(`${base}${sep}`)) {
    throw new BlockPilotError('INSTANCE_DIR_MISSING', `不是实例目录：${dir}`)
  }
  if (!existsSync(dir)) {
    throw new BlockPilotError('INSTANCE_DIR_MISSING', `实例目录不存在：${dir}`)
  }
  return dir
}

/** 目标实例名不能已被占用。clone / create 都靠它，避免覆盖别人的实例。 */
export function assertInstanceFree(root: string, id: string): string {
  const layout = resolveLayout(root, id)
  const dir = resolve(layout.gameDir)
  const base = resolve(root, 'instances')
  if (dir !== base && !dir.startsWith(`${base}${sep}`)) {
    throw new BlockPilotError('INSTANCE_DIR_MISSING', `不是实例目录：${dir}`)
  }
  if (existsSync(dir)) {
    throw new BlockPilotError('INSTANCE_EXISTS', `实例已存在：${dir}`, {
      hint: '换一个名字，或先删掉它',
    })
  }
  return dir
}
