import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { InstanceSummary } from 'blockpilot'
import { instancesDir, listInstances } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import type { Config } from '../config.js'
import { renderInstances } from '../render/instances.js'

/** 列出根目录下的全部实例。只读、离线、不读 jar。 */
export function registerInstances(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_instances',
      description:
        '列出游戏根目录下的全部实例（只读）：实例名、MC 版本与加载器、启停用的模组数、' +
        '上次部署是否完整。不读 jar、不联网，几百毫秒内返回。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const payload = value as unknown as { dir: string; instances: InstanceSummary[] }
          return [{ type: 'text', text: renderInstances(payload.dir, payload.instances) }]
        },
      },
      isConcurrencySafe: () => true,
      timeoutMs: 10_000,
      async execute(args) {
        const root = args.root !== undefined && args.root !== '' ? args.root : config.root
        return asJson({ dir: instancesDir(root), instances: listInstances(root) })
      },
    }),
  )
}
