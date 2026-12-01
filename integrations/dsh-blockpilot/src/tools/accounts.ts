import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { authStorePath, createCredentialStore, loadStore } from 'blockpilot'
import { asJson } from '../adapter/json.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'

/**
 * 列已保存的账号。只读，且**绝不返回令牌**。
 *
 * `AuthAccount` 里带着 accessToken / refreshToken，直接透传等于把凭据塞进
 * 模型上下文和聊天记录。这里只挑出给人看的四个字段。
 */
export function registerAccounts(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_accounts',
      description:
        '列出已保存的 Minecraft 账号（只有名字和过期时间，不含任何令牌）。\n' +
        '用来判断能不能走正版身份启动；没有账号时 blockpilot_launch 会走离线模式。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => {
          const v = value as unknown as {
            accounts: readonly { name: string; expired: boolean; active: boolean }[]
          }
          if (v.accounts.length === 0) {
            return [{ type: 'text', text: '没有已保存的账号，启动会走离线模式' }]
          }
          const lines = v.accounts.map((a) => {
            const flags = [a.active ? '默认' : '', a.expired ? '已过期（下次使用自动刷新）' : '']
              .filter((x) => x !== '')
              .join('，')
            return `  ${a.name}${flags === '' ? '' : `  ${flags}`}`
          })
          return [{ type: 'text', text: lines.join('\n') }]
        },
      },
      isConcurrencySafe: () => true,
      timeoutMs: 15_000,
      execute(args) {
        const layout = layoutFor(config, args.root, args.instance)
        const store = loadStore(
          authStorePath(layout.root),
          createCredentialStore(join(layout.root, 'auth')),
        )
        const now = Date.now()
        return Promise.resolve(
          asJson({
            accounts: store.accounts.map((account) => ({
              name: account.name,
              uuid: account.uuid,
              userType: account.userType,
              expiresAt: account.expiresAt,
              expired: account.expiresAt <= now,
              active: store.active === account.uuid,
            })),
          }),
        )
      },
    }),
  )
}
