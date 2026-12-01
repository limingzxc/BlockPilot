import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { LoaderKind } from 'blockpilot'
import { createLoaderInstall, loaderNeedsJava, SUPPORTED_LOADERS } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot } from '../adapter/guard.js'
import { runWrite } from '../adapter/write.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderWriteResult } from '../render/write-result.js'

/**
 * 装加载器。CLI 是 `fabric` / `quilt` / `forge` / `neoforge` 四个子命令，
 * 工具层合成一个，靠 `kind` 分派——对模型来说「装哪个加载器」是一个枚举，
 * 不是四个需要各读一遍描述的工具。
 */
export function registerLoader(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_loader',
      description:
        '安装模组加载器（fabric / quilt / forge / neoforge）。会下载并写盘，默认需要审批，没有 dry-run。\n' +
        'Forge 和 NeoForge 要先跑原版 setup 并需要一个能用的 JVM，必须显式传 java。',
      parameters: {
        kind: {
          type: 'string',
          required: true,
          enum: ['fabric', 'quilt', 'forge', 'neoforge'],
          description: '加载器类型',
        },
        gameVersion: { type: 'string', required: true, description: '游戏版本，如 1.20.1' },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        loaderVersion: { type: 'string', description: '加载器版本；缺省取最新兼容版' },
        java: { type: 'string', description: 'Forge / NeoForge installer 用的 java 路径' },
        legacy: { type: 'boolean', description: 'Fabric：强制 Legacy Fabric' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: renderWriteResult(value) }],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        const kind = args.kind as LoaderKind
        if (!SUPPORTED_LOADERS.has(kind)) {
          throw new BlockPilotToolError('UNSUPPORTED_LOADER', `不支持的加载器：${args.kind}`)
        }

        const java = args.java ?? config.java
        if (loaderNeedsJava(kind) && (java === undefined || java === '')) {
          throw new BlockPilotToolError(
            'NEED_JAVA',
            `${kind} 的 installer 需要一个能用的 JVM`,
            '用 blockpilot_java 看本机有哪些 Java，再把路径传给 java 参数',
          )
        }

        const layout = layoutFor(config, args.root, args.instance)
        assertInsideRoot(layout.gameDir, layout.root)

        return runWrite(ctx, config, {
          tool: 'blockpilot_loader',
          kind: 'blockpilot-loader',
          label: `${kind} ${args.gameVersion} -> ${layout.instanceId}`,
          dryRun: false,
          exec,
          op: createLoaderInstall({
            kind,
            layout,
            gameVersion: args.gameVersion,
            mirror: config.china,
            ...(java === undefined || java === '' ? {} : { java }),
            ...(args.loaderVersion === undefined ? {} : { loaderVersion: args.loaderVersion }),
            ...(args.legacy === true ? { legacy: true } : {}),
            ...(config.proxy === undefined ? {} : { proxy: config.proxy }),
          }),
        })
      },
    }),
  )
}
