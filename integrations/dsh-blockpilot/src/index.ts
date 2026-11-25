import type { Context } from '@deepseek-ai/cordis'
import { registerWriteApproval } from './adapter/approval.js'
import type { Config as ConfigShape } from './config.js'
import { Config } from './config.js'
import { registerDeploy } from './tools/deploy.js'
import { registerDiagnose } from './tools/diagnose.js'
import { registerInstall } from './tools/install.js'
import { registerLogs } from './tools/logs.js'
import { registerPreflight } from './tools/preflight.js'
import { registerUpdateCheck } from './tools/update-check.js'
import { registerVerify } from './tools/verify.js'

export const name = 'dsh-blockpilot'

/** 工具注册表就绪后才加载本插件。 */
export const inject = ['tools']

export { Config }

export function apply(ctx: Context, config: ConfigShape): void {
  // 只读五件套始终注册。
  registerPreflight(ctx, config)
  registerDiagnose(ctx, config)
  registerVerify(ctx, config)
  registerLogs(ctx, config)
  registerUpdateCheck(ctx, config)

  // 写工具默认不注册；开启后每次调用走 DSH 审批。
  if (config.allowWrite) {
    registerDeploy(ctx, config)
    registerInstall(ctx, config)
    registerWriteApproval(ctx, config)
  }
}
