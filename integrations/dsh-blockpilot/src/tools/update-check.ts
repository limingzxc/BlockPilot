import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { UpdateCheckResult } from 'blockpilot'
import { checkUpdates } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { layoutFor, sourcesFor } from '../context.js'
import { renderUpdate } from '../render/update.js'

export function registerUpdateCheck(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_update_check',
      description: '检查实例里已装模组是否有新版本（只读，不应用更新）。需要联网。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [
          { type: 'text', text: renderUpdate(value as unknown as UpdateCheckResult) },
        ],
      },
      isConcurrencySafe: () => true,
      timeoutMs: 120_000,
      async execute(args, exec) {
        const layout = layoutFor(config, args.root, args.instance)
        const sources = sourcesFor(config)
        const op = checkUpdates({
          gameDir: layout.gameDir,
          resolver: sources.modrinth,
          versionSource: sources.modrinth,
          cfResolver: sources.curseforge,
          concurrency: config.concurrency,
        })
        return asJson(await collectOperation(op, exec.signal))
      },
    }),
  )
}
