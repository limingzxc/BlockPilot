import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createJavaInstall } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { asJson } from '../adapter/json.js'
import { runWrite } from '../adapter/write.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderWriteResult } from '../render/write-result.js'

const MIN_MAJOR = 8

/** 从 Adoptium 下 JRE 到 `<root>/java`。国内走清华 TUNA，仍按 sha256 校验。 */
export function registerJavaInstall(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_java_install',
      description:
        '从 Adoptium 下载指定大版本的 JRE 到 <root>/java。会下载并写盘，默认需要审批。\n' +
        '已经有这个大版本时直接命中、不重复下载。装之前先用 blockpilot_java 确认真的缺。',
      parameters: {
        major: { type: 'number', required: true, description: 'Java 大版本，如 17 / 21 / 25' },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        dryRun: { type: 'boolean', description: '只返回计划，不下载、不写盘' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: renderWriteResult(value) }],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        if (!Number.isInteger(args.major) || args.major < MIN_MAJOR) {
          throw new BlockPilotToolError(
            'BAD_JAVA_MAJOR',
            `无效的 Java 大版本：${args.major}`,
            `给一个不小于 ${MIN_MAJOR} 的整数`,
          )
        }

        const layout = layoutFor(config, args.root, undefined)

        if (args.dryRun === true) {
          return asJson({
            written: false,
            plan: { major: args.major, javaDir: join(layout.root, 'java') },
          })
        }

        return runWrite(ctx, config, {
          tool: 'blockpilot_java_install',
          kind: 'blockpilot-java-install',
          label: `java ${args.major}`,
          dryRun: false,
          exec,
          op: createJavaInstall({
            layout,
            major: args.major,
          }),
        })
      },
    }),
  )
}
