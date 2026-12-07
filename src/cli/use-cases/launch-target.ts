/**
 * 「要启动的是哪个目录、哪个版本」的唯一解析点。
 *
 * `launch` 与 `run` 只差「打印命令」与「真的启动」，选目标这一步两边必须一致：
 * 以前各自写一份，`--dir` 加了一处漏一处，就会变成「launch 能跑 run 说找不到版本」。
 *
 * 两条路：
 * - 默认：实例在 `<root>/instances/<instance>` 下，版本 id 由位置参数给。
 * - `--dir`：直接接管用户已有的 `.minecraft`（官方启动器 / HMCL），不搬文件；
 *   版本 id 可以省略，从目录自己的 `versions/` 里挑（见 `detectVersionIdentity`）。
 */
import { detectVersionIdentity } from '../../core/instance/identity.js'
import type { Layout } from '../../core/layout.js'
import { resolveAdoptedLayout } from '../../core/layout.js'
import type { CommandContext } from '../command/context.js'
import { positional } from '../shared/args.js'

export interface LaunchTarget {
  readonly layout: Layout
  /** 位置参数或目录里认出来的版本 id；都没有时 undefined */
  readonly versionId?: string
  /** 走的是 `--dir` 时带上，命令层用它把「目录里找不到版本」说清楚 */
  readonly dir?: string
}

export function launchTarget(ctx: CommandContext): LaunchTarget {
  const versionId = positional(ctx)
  const dir = ctx.value('--dir')
  if (dir === undefined) {
    return { layout: ctx.layout, ...(versionId === undefined ? {} : { versionId }) }
  }
  // 目录不存在 / 是文件时这里抛 LayoutError，由 main 统一渲染成一句人话
  const layout = resolveAdoptedLayout(ctx.root, dir)
  const resolved = versionId ?? detectVersionIdentity(dir).versionId
  return { layout, dir, ...(resolved === undefined ? {} : { versionId: resolved }) }
}
