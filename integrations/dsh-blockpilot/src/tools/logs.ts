import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { LogEntry } from 'blockpilot'
import { listLogs } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderLogs } from '../render/logs.js'

export function registerLogs(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_logs',
      description: '列出实例 logs/ 下的会话日志（只读）：路径、大小、修改时间。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        limit: { type: 'integer', description: '最多返回多少条，默认 20' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const payload = value as unknown as { dir: string; logs: LogEntry[] }
          return [{ type: 'text', text: renderLogs(payload.dir, payload.logs) }]
        },
      },
      isConcurrencySafe: () => true,
      timeoutMs: 10_000,
      async execute(args) {
        const layout = layoutFor(config, args.root, args.instance)
        const dir = join(layout.gameDir, 'logs')
        const limit = Math.min(Math.max(args.limit ?? 20, 1), 200)
        return asJson({ dir, logs: listLogs(dir).slice(0, limit) })
      },
    }),
  )
}
