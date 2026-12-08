import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { LoaderKind } from 'blockpilot'
import { assertInstanceFree, createInstance } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot } from '../adapter/guard.js'
import { asJson } from '../adapter/json.js'
import { runWrite } from '../adapter/write.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderWriteResult } from '../render/write-result.js'

const KINDS: readonly LoaderKind[] = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge']

/** 新建一个能跑的实例：装原版 + 加载器。整合包请用 blockpilot_deploy。 */
export function registerCreate(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_create',
      description:
        '新建一个能直接启动的实例：装原版 + 指定加载器。会下载并写盘，默认需要审批。\n' +
        '和 blockpilot_deploy 的区别：create 没有整合包，适合「我想要一个干净的 1.21.1 Fabric」。\n' +
        '目标实例已存在会报 INSTANCE_EXISTS，不覆盖。',
      parameters: {
        gameVersion: { type: 'string', required: true, description: 'MC 版本，如 1.21.1' },
        loader: {
          type: 'string',
          enum: [...KINDS],
          description: '加载器，缺省 vanilla',
        },
        loaderVersion: { type: 'string', description: '加载器版本；缺省取最新兼容版' },
        java: { type: 'string', description: 'Forge / NeoForge 跑 installer 用的 java 路径' },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        dryRun: { type: 'boolean', description: '只返回将要做什么，不下载、不写盘' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: renderWriteResult(value) }],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        const layout = layoutFor(config, args.root, args.instance)
        assertInsideRoot(layout.gameDir, layout.root)

        const kind = (args.loader ?? 'vanilla') as LoaderKind
        if (!KINDS.includes(kind)) {
          throw new BlockPilotToolError(
            'BAD_LOADER',
            `不认识的加载器：${String(args.loader)}`,
            `可用：${KINDS.join(' / ')}`,
          )
        }

        // 计划直接返回，不能消费没有预演语义的安装 Operation。
        if (args.dryRun === true) {
          return asJson({
            written: false,
            plan: {
              instanceId: layout.instanceId,
              gameDir: layout.gameDir,
              gameVersion: args.gameVersion,
              loader: { kind, version: args.loaderVersion ?? 'latest' },
            },
          })
        }
        assertInstanceFree(layout.root, layout.instanceId)

        return runWrite(ctx, config, {
          tool: 'blockpilot_create',
          kind: 'blockpilot-create',
          label: `create ${args.gameVersion} ${kind} -> ${layout.instanceId}`,
          dryRun: false,
          exec,
          op: createInstance({
            layout,
            gameVersion: args.gameVersion,
            loader: {
              kind,
              version: args.loaderVersion ?? 'latest',
            },
            mirror: config.china,
            ...(args.java === undefined ? {} : { java: args.java }),
          }),
        })
      },
    }),
  )
}
