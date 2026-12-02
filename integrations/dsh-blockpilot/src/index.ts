import type { Context } from '@deepseek-ai/cordis'
import { registerWriteApproval } from './adapter/approval.js'
import type { Config as ConfigShape } from './config.js'
import { Config } from './config.js'
import { registerAccounts } from './tools/accounts.js'
import { registerAssets } from './tools/assets.js'
import { registerConfig } from './tools/config.js'
import { registerCreate } from './tools/create.js'
import { registerDeploy } from './tools/deploy.js'
import { registerDiagnose } from './tools/diagnose.js'
import { registerInstall } from './tools/install.js'
import { registerInstances } from './tools/instances.js'
import { registerJava } from './tools/java.js'
import { registerJavaInstall } from './tools/java-install.js'
import { registerLaunch } from './tools/launch.js'
import { registerLoader } from './tools/loader.js'
import { registerLogs } from './tools/logs.js'
import { registerModToggle } from './tools/mod-toggle.js'
import { registerMods } from './tools/mods.js'
import { registerPreflight } from './tools/preflight.js'
import { registerSetup } from './tools/setup.js'
import { registerUpdateCheck } from './tools/update-check.js'
import { registerVerify } from './tools/verify.js'

export const name = 'dsh-blockpilot'

/** 工具注册表就绪后才加载本插件。 */
export const inject = ['tools']

export { Config }

export function apply(ctx: Context, config: ConfigShape): void {
  // 零风险十件套：不写盘、不启动游戏、不下载。launch 只生成命令。
  registerPreflight(ctx, config)
  registerDiagnose(ctx, config)
  registerVerify(ctx, config)
  registerLogs(ctx, config)
  registerUpdateCheck(ctx, config)
  registerLaunch(ctx, config)
  registerJava(ctx, config)
  registerAccounts(ctx, config)
  registerInstances(ctx, config)
  registerMods(ctx, config)

  // 写工具默认不注册；开启后每次调用走 DSH 审批。
  if (config.allowWrite) {
    registerDeploy(ctx, config)
    registerInstall(ctx, config)
    registerSetup(ctx, config)
    registerAssets(ctx, config)
    registerLoader(ctx, config)
    registerConfig(ctx, config)
    registerJavaInstall(ctx, config)
    registerCreate(ctx, config)
    registerModToggle(ctx, config)
    registerWriteApproval(ctx, config)
  }
}
