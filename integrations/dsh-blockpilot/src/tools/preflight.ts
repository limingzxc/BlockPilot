import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { PreflightReport } from 'blockpilot'
import { createPreflight } from 'blockpilot'
import { assertReadableTarget } from '../adapter/guard.js'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { hostFor, sourcesFor } from '../context.js'
import { renderPreflight } from '../render/preflight.js'

export function registerPreflight(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_preflight',
      description:
        '检查 Minecraft 整合包或实例目录能否运行。不下载、不启动游戏、不登录。\n' +
        '支持 .mrpack、CurseForge .zip 和实例目录。verdict=unknown 表示有模组没能校验，' +
        '不等于 ok，不要对用户说“没问题”。',
      parameters: {
        path: {
          type: 'string',
          required: true,
          description: '整合包文件或实例目录的绝对路径',
        },
        includeHost: {
          type: 'boolean',
          description: '是否检测本机 Java 与内存（多花 1–3 秒）',
        },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [
          {
            type: 'text',
            text: renderPreflight(value as unknown as PreflightReport, config.maxFindings),
          },
        ],
      },
      isConcurrencySafe: () => true,
      timeoutMs: 180_000,
      async execute(args, exec) {
        const target = assertReadableTarget(args.path, config.allowedRoots)
        const sources = sourcesFor(config)
        const host = args.includeHost === true ? await hostFor(config) : undefined

        const op = createPreflight({
          target,
          source: sources.modrinth,
          curseforge: sources.curseforge,
          ...(host === undefined ? {} : { host }),
        })
        return asJson(await collectOperation(op, exec.signal))
      },
    }),
  )
}
