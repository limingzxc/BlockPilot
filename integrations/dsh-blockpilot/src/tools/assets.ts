import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createAssetsSetup } from 'blockpilot'
import { runWrite } from '../adapter/write.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderWriteResult } from '../render/write-result.js'

/** 下载 assets 对象：音效 / 语言 / 字体，约 600 MB、3000+ 文件。 */
export function registerAssets(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_assets',
      description:
        '下载这个版本需要的 assets 对象（音效、语言、字体）。约 600 MB、3000+ 文件，会写盘，默认需要审批。\n' +
        '1.19+ 必装：缺了会崩在标题画面。dryRun=true 只算要下载多少。',
      parameters: {
        versionId: { type: 'string', required: true, description: '游戏版本 id，如 1.20.1' },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        dryRun: { type: 'boolean', description: '只返回下载计划，不下载、不写盘' },
        concurrency: { type: 'number', description: '下载并发，缺省取配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: renderWriteResult(value) }],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        // assets 落在 <root>/assets，与实例无关；不需要 assertInsideRoot
        const layout = layoutFor(config, args.root, undefined)

        return runWrite(ctx, config, {
          tool: 'blockpilot_assets',
          kind: 'blockpilot-assets',
          label: `assets ${args.versionId}`,
          dryRun: args.dryRun === true,
          exec,
          op: createAssetsSetup({
            layout,
            versionId: args.versionId,
            dryRun: args.dryRun === true,
            mirror: config.china,
            concurrency: args.concurrency ?? config.concurrency,
          }),
        })
      },
    }),
  )
}
