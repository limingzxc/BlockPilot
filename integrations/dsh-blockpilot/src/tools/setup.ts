import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createVanillaSetup } from 'blockpilot'
import { assertInsideRoot } from '../adapter/guard.js'
import { runWrite } from '../adapter/write.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderWriteResult } from '../render/write-result.js'

/** 装原版：client jar + libraries + assetIndex + 解压 natives。 */
export function registerSetup(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_setup',
      description:
        '安装原版 Minecraft：client jar、libraries、assetIndex、解压 natives。会下载并写盘，默认需要审批。\n' +
        'dryRun=true 只算要下载什么。装整合包优先用 blockpilot_deploy，它会把原版一起装好。',
      parameters: {
        versionId: { type: 'string', required: true, description: '游戏版本 id，如 1.20.1' },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        dryRun: { type: 'boolean', description: '只返回下载计划，不下载、不写盘' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: renderWriteResult(value) }],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        const layout = layoutFor(config, args.root, args.instance)
        assertInsideRoot(layout.gameDir, layout.root)

        return runWrite(ctx, config, {
          tool: 'blockpilot_setup',
          kind: 'blockpilot-setup',
          label: `setup ${args.versionId} -> ${layout.instanceId}`,
          dryRun: args.dryRun === true,
          exec,
          op: createVanillaSetup({
            layout,
            versionId: args.versionId,
            dryRun: args.dryRun === true,
            mirror: config.china,
          }),
        })
      },
    }),
  )
}
