import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { setModsEnabled } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot } from '../adapter/guard.js'
import { asJson } from '../adapter/json.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'

/** 改模组启停：只改名，不动内容，可回滚。 */
export function registerModToggle(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_mod_toggle',
      description:
        '启用或禁用实例里的模组：只把 jar 改名加/去 .disabled 后缀，不动内容，可随时改回来。\n' +
        '名字是 mods/ 里的文件名（可以省掉 .jar），不是 modId——modId 与文件名不能互相推导。\n' +
        '要先看清有哪些文件，用 blockpilot_mods。',
      parameters: {
        files: {
          type: 'array',
          items: { type: 'string' },
          required: true,
          description: '模组文件名，如 sodium-fabric-0.5.11.jar；可省掉 .jar',
        },
        enabled: {
          type: 'boolean',
          required: true,
          description: 'true 启用，false 禁用',
        },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        dryRun: { type: 'boolean', description: '只返回将要改哪些文件，不动磁盘' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const r = value as unknown as {
            written: boolean
            results: { file: string; enabled: boolean; changed: boolean }[]
          }
          const lines = [`written=${r.written} count=${r.results.length}`]
          for (const item of r.results) {
            const state = item.enabled ? 'on' : 'off'
            lines.push(`  - ${item.file} -> ${state}${item.changed ? '' : ' (unchanged)'}`)
          }
          return [{ type: 'text', text: lines.join('\n') }]
        },
      },
      isConcurrencySafe: () => false,
      async execute(args) {
        const layout = layoutFor(config, args.root, args.instance)
        assertInsideRoot(layout.mods, layout.root)

        if (args.files.length === 0) {
          throw new BlockPilotToolError('BAD_ARGS', 'files 不能为空', '给至少一个文件名')
        }

        if (args.dryRun === true) {
          return asJson({
            written: false,
            results: args.files.map((file) => ({ file, enabled: args.enabled, changed: false })),
          })
        }

        if (config.allowWrite !== true) {
          throw new BlockPilotToolError(
            'WRITE_DISABLED',
            'blockpilot_mod_toggle 未启用',
            '把 allowWrite 设为 true',
          )
        }

        const results = setModsEnabled(layout.gameDir, args.files, args.enabled)
        return asJson({ written: true, results })
      },
    }),
  )
}
