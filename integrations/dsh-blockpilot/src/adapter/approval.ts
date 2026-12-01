import type { Context } from '@deepseek-ai/cordis'
import type { Config } from '../config.js'
import { WRITE_TOOLS } from '../tools/names.js'

const GATED = new Set<string>(WRITE_TOOLS)

/**
 * 写工具的审批门禁。
 *
 * 名单来自 `tools/names.ts`，不在这里另写一份——两处硬编码迟早会分叉，
 * 而分叉的后果是新加的写工具静默绕过审批。`ask` 会交给 DSH 的审批服务，
 * 没有审批服务时按拒绝处理（fail closed），不会静默放行。
 */
export function registerWriteApproval(ctx: Context, config: Config): void {
  if (config.writeApproval === 'never') return

  ctx.on('tools/pre-execute', async (exec, next) => {
    if (!GATED.has(exec.name)) return next()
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
