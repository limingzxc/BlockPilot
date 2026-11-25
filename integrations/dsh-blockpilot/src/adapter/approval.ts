import type { Context } from '@deepseek-ai/cordis'
import type { Config } from '../config.js'

const WRITE_TOOLS = new Set(['blockpilot_deploy', 'blockpilot_install'])

/**
 * 写工具的审批门禁。
 *
 * 只对 deploy / install 生效；读工具直接 next()。`ask` 会交给 DSH 的审批服务，
 * 没有审批服务时按拒绝处理（fail closed），不会静默放行。
 */
export function registerWriteApproval(ctx: Context, config: Config): void {
  if (config.writeApproval === 'never') return

  ctx.on('tools/pre-execute', async (exec, next) => {
    if (!WRITE_TOOLS.has(exec.name)) return next()
    return {
      kind: 'ask',
      reason: `${exec.name} 会写入磁盘`,
      displayReason: {
        en: `${exec.name} will write to disk. Continue?`,
        zh: `${exec.name} 会写入磁盘，是否继续？`,
      },
    }
  })
}
