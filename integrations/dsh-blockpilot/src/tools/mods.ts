import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { ModsDirScan } from 'blockpilot'
import { scanModsDir } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderMods } from '../render/mods.js'

/** 列出实例里的模组，按启用状态分组。只读。 */
export function registerMods(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_mods',
      description:
        '列出实例 mods/ 里的模组（只读），分成启用与已禁用两组。' +
        '禁用 = 文件名带 .disabled 后缀，与 HMCL / Prism 一致。要改启停用 blockpilot_mod_toggle。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const scan = value as unknown as ModsDirScan
          return [{ type: 'text', text: renderMods(scan.dir, scan) }]
        },
      },
      isConcurrencySafe: () => true,
      timeoutMs: 10_000,
      async execute(args) {
        const layout = layoutFor(config, args.root, args.instance)
        return asJson(scanModsDir(layout.gameDir))
      },
    }),
  )
}
