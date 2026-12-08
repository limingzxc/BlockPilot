import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { AuthAccount, LaunchPlan } from 'blockpilot'
import {
  authStorePath,
  createCredentialStore,
  createLaunchPlan,
  readConfig,
  redactArgs,
  redactSecrets,
  resolveAccount,
  selectJava,
} from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { formatLaunchCommand, type LaunchShell } from '../render/launch-command.js'

/**
 * 生成启动命令，**不启动游戏**。
 *
 * 与 CLI 的 `launch` 有一处刻意的分歧：CLI 缺省用「上次登录的账号」，
 * 这里缺省走离线。理由是插件的返回值会进模型上下文与聊天记录，
 * 而启动命令里带着真实 accessToken——默认路径必须不产生需要脱敏的字符串。
 *
 * 显式传 `account` 时才解析在线身份，且输出一律脱敏：拿到的是
 * `--accessToken ***`，跑不了，要看真命令得回 CLI 跑 `blockpilot launch --raw`。
 */
export function registerLaunch(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_launch',
      description:
        '生成启动命令，不会启动游戏、不写盘。\n' +
        '默认生成离线模式的命令，可以直接复制到终端执行；' +
        '需要正版身份时显式传 account，此时命令里的令牌会被替换成 ***（无法直接执行）。\n' +
        '返回里的 missing 非空说明文件还没装齐，先跑 setup / deploy。',
      parameters: {
        versionId: {
          type: 'string',
          required: true,
          description: '要启动的版本或实例版本 id，如 1.20.1-forge-47.3.22',
        },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        account: {
          type: 'string',
          description: '已保存的正版账号名或 uuid；不传则走离线模式',
        },
        username: { type: 'string', description: '离线模式显示的玩家名，缺省 Player' },
        java: { type: 'string', description: '指定 java 路径；缺省自动挑' },
        shell: {
          type: 'string',
          enum: ['powershell', 'posix'],
          description: '复制命令时使用的 shell；Windows 默认 PowerShell，其他平台默认 POSIX sh',
        },
        memoryMiB: { type: 'number', description: '最大堆内存（MB）；缺省读实例配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const v = value as unknown as {
            mode: string
            playerName: string
            java: string
            command: string
            shell: LaunchShell
            missing: readonly string[]
          }
          const lines = [
            `模式      ${v.mode === 'online' ? `${v.playerName}（正版，令牌已打码）` : `${v.playerName}（离线）`}`,
            `Java      ${v.java}`,
            '',
            `命令（${v.shell === 'powershell' ? 'PowerShell' : 'POSIX sh'}，不会自动执行）：`,
            v.command,
          ]
          if (v.missing.length > 0) {
            lines.push('', `还有 ${v.missing.length} 个文件没装齐：`)
            lines.push(...v.missing.slice(0, 8).map((m) => `  ${m}`))
          }
          return [{ type: 'text', text: lines.join('\n') }]
        },
      },
      isConcurrencySafe: () => true,
      timeoutMs: 120_000,
      async execute(args, exec) {
        const layout = layoutFor(config, args.root, args.instance)
        const instanceConfig = readConfig(layout.gameDir)
        const explicitJava = args.java || instanceConfig.javaPath

        const java = await selectJava({
          versionId: args.versionId,
          layoutRoot: layout.root,
          layout,
          signal: exec.signal,
          ...(explicitJava === undefined ? {} : { explicit: explicitJava }),
        })
        if (!java.ok) {
          throw new BlockPilotToolError(
            'NEED_JAVA',
            java.message,
            java.needMajor === undefined
              ? '用 blockpilot_java 看本机有哪些 Java'
              : `这个版本需要 Java ${java.needMajor}，用 blockpilot_java_install 安装`,
          )
        }

        // 只有显式点名才解析在线身份；默认路径完全不碰账号存档
        const wantsOnline = args.account !== undefined && args.account !== ''
        let account: AuthAccount | undefined
        if (wantsOnline) {
          const resolved = await resolveAccount({
            storePath: authStorePath(layout.root),
            selector: args.account,
            credentials: createCredentialStore(join(layout.root, 'auth')),
            signal: exec.signal,
          })
          if (resolved.kind !== 'online') {
            throw new BlockPilotToolError(
              'AUTH_ACCOUNT_NOT_FOUND',
              resolved.reason,
              '用 blockpilot_accounts 看已保存的账号，或在 CLI 里跑 blockpilot login',
            )
          }
          account = resolved.account
        }

        const memoryMiB = args.memoryMiB ?? instanceConfig.memoryMiB
        const plan = await collectOperation(
          createLaunchPlan({
            versionId: args.versionId,
            layout,
            java: java.path,
            username: args.username ?? 'Player',
            ...(account === undefined ? {} : { account }),
            ...(memoryMiB === undefined ? {} : { maxMemoryMiB: memoryMiB }),
            ...(instanceConfig.jvmArgs === undefined
              ? {}
              : { extraJvmArgs: instanceConfig.jvmArgs }),
            mirror: config.china,
          }),
          exec.signal,
        )

        // 脱敏发生在产出这一处：`args` 与拼好的 `command` 都必须先过一遍，
        // 否则 `--accessToken` 会原样进模型上下文（ADR-0040 的同一条理由）。
        return asJson(buildLaunchResponse(plan, args.shell))
      },
    }),
  )
}

export interface LaunchResponse {
  readonly started: false
  readonly mode: 'online' | 'offline'
  readonly playerName: string
  readonly versionId: string
  readonly mainClass: string
  readonly cwd: string
  readonly java: string
  readonly classpathCount: number
  /** 拼好的完整命令行，令牌已打码 */
  readonly command: string
  readonly shell: LaunchShell
  /** 参数数组，令牌已打码；直接序列化就能写进脚本 */
  readonly args: readonly string[]
  readonly missing: readonly string[]
  readonly assets: LaunchPlan['assets']
  /** 是否发生过脱敏（在线模式恒为 true） */
  readonly redacted: boolean
}

/**
 * 启动计划 → 工具返回值。
 *
 * 单独抽出来是为了能被直接测：构造一个带 `--accessToken` 的假计划，
 * 断言输出里既没有真令牌、也没有漏掉脱敏。这条路径是 CLI 的
 * `renderLaunch` 覆盖不到的——那条只脱敏终端文本。
 */
export function buildLaunchResponse(
  plan: LaunchPlan,
  shell: LaunchShell = process.platform === 'win32' ? 'powershell' : 'posix',
): LaunchResponse {
  const safeArgs = redactArgs(plan.args)
  return {
    started: false,
    mode: plan.mode,
    playerName: plan.playerName,
    versionId: plan.versionId,
    mainClass: plan.mainClass,
    cwd: plan.cwd,
    java: plan.java,
    classpathCount: plan.classpath.length,
    command: formatLaunchCommand(redactSecrets(plan.java), safeArgs, plan.cwd, shell),
    shell,
    args: safeArgs,
    missing: plan.missing,
    assets: plan.assets,
    redacted: plan.mode === 'online',
  }
}
