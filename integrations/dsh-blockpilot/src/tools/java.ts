import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createJavaScan, requiredJavaMajor } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'

/**
 * 列本机可用的 Java。只读：只探测已存在的可执行文件，不下载。
 *
 * 给了 `gameVersion` 时顺带给出「这个版本需要哪个大版本」。这张表是下限，
 * 权威来源是版本 JSON；两者不一致时以 JSON 为准，所以这里把它标成 hint。
 */
export function registerJava(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_java',
      description:
        '列出本机可用的 Java 运行时，不下载、不安装。\n' +
        '给 gameVersion 时会附上该版本需要的 Java 大版本，用来判断现有的够不够。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        gameVersion: {
          type: 'string',
          description: '游戏版本，如 1.20.1 或 26.2；给了才算需要的大版本',
        },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const v = value as unknown as {
            installs: readonly { path: string; major: number; version: string; source: string }[]
            requiredMajor?: number
            rejected: readonly { path: string; reason: string }[]
          }
          const lines: string[] = []
          if (v.requiredMajor !== undefined) lines.push(`需要的 Java  ${v.requiredMajor}`, '')
          if (v.installs.length === 0) {
            lines.push('本机没扫到可用的 Java')
          } else {
            for (const j of v.installs) {
              lines.push(`  ${String(j.major).padStart(2)}  ${j.version}  ${j.path}  (${j.source})`)
            }
          }
          if (v.rejected.length > 0) {
            lines.push('', `扫到但探测失败 ${v.rejected.length} 个`)
          }
          return [{ type: 'text', text: lines.join('\n') }]
        },
      },
      isConcurrencySafe: () => true,
      timeoutMs: 60_000,
      async execute(args, exec) {
        const layout = layoutFor(config, args.root, args.instance)
        const scan = await collectOperation(createJavaScan({ root: layout.root }), exec.signal)
        return asJson({
          ...scan,
          ...(args.gameVersion === undefined || args.gameVersion === ''
            ? {}
            : { requiredMajor: requiredJavaMajor(args.gameVersion) }),
        })
      },
    }),
  )
}
