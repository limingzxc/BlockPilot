/**
 * 实例用例：layout / root → 实例数据 的唯一读取点。
 *
 * 命令不再直接依赖 `core/instance/*`；将来实例目录形状或配置格式变化时，
 * 只需改这里。
 */

import { createInstance } from '../../core/create/index.js'
import { createClone } from '../../core/instance/clone.js'
import { readConfig } from '../../core/instance/config.js'
import { deleteInstance, previewInstance } from '../../core/instance/delete.js'
import { assertInstanceFree } from '../../core/instance/dir.js'
import { listInstances } from '../../core/instance/list.js'
import type { LoaderRef } from '../../core/instance.js'
import type { CommandContext } from '../command/context.js'

export type { CreateResult } from '../../core/create/index.js'
export type { CloneResult } from '../../core/instance/clone.js'
export type { InstanceFootprint } from '../../core/instance/delete.js'
export type { InstanceSummary, LockState } from '../../core/instance/list.js'
export { instancesDir } from '../../core/instance/list.js'
export { deleteInstance, previewInstance }

/** 克隆实例的装配点：命令只给名字，路径解析在 core 里。 */
export function cloneInstance(
  ctx: CommandContext,
  from: string,
  to: string,
): ReturnType<typeof createClone> {
  return createClone({ root: ctx.root, from, to })
}

export function instanceConfig(
  ctx: CommandContext,
  gameDir = ctx.layout.gameDir,
): ReturnType<typeof readConfig> {
  return readConfig(gameDir)
}

/** 全部实例的摘要。只读、离线，不读 jar。 */
export function instanceSummaries(ctx: CommandContext): ReturnType<typeof listInstances> {
  return listInstances(ctx.root)
}

/**
 * 新建实例的装配点：命令只给版本与加载器，路径与镜像策略在这里补齐。
 *
 * 先 `assertInstanceFree` 再建：`create` 不覆盖已有实例，
 * 否则一次手滑就把别人的实例盖掉一半。
 */
export function newInstance(
  ctx: CommandContext,
  req: { readonly gameVersion: string; readonly loader: LoaderRef; readonly java?: string },
): ReturnType<typeof createInstance> {
  assertInstanceFree(ctx.root, ctx.instance)
  return createInstance({
    layout: ctx.layout,
    gameVersion: req.gameVersion,
    loader: req.loader,
    sources: ctx.sources,
    mirror: ctx.china,
    ...(req.java === undefined ? {} : { java: req.java }),
    ...(ctx.proxy === undefined ? {} : { proxy: ctx.proxy }),
  })
}
