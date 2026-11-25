import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { VerifyResult } from 'blockpilot'
import { createVerify } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderVerify } from '../render/verify.js'

export function registerVerify(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_verify',
      description: '按实例的 .blockpilot/lock.json 核对已装文件：缺失与哈希不符。只读，不联网。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [
          { type: 'text', text: renderVerify(value as unknown as VerifyResult) },
        ],
      },
      isConcurrencySafe: () => true,
      timeoutMs: 120_000,
      async execute(args, exec) {
        const layout = layoutFor(config, args.root, args.instance)
        const op = createVerify({ gameDir: layout.gameDir })
        return asJson(await collectOperation(op, exec.signal))
      },
    }),
  )
}
