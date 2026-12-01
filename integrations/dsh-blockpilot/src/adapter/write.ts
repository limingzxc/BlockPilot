import type { Context } from '@deepseek-ai/cordis'
import type { Operation } from 'blockpilot'
import type { Config } from '../config.js'
import { BlockPilotToolError } from './errors.js'
import { completedOutcome, jobsOf, outcomeFromError } from './jobs.js'
import { asJson } from './json.js'
import { collectOperation } from './operation.js'

export interface WriteRunOptions {
  /** 工具名，只用于错误消息 */
  readonly tool: string
  /** job 的 kind，形如 blockpilot-setup */
  readonly kind: string
  /** job 列表里显示的一行 */
  readonly label: string
  readonly op: Operation<unknown>
  readonly dryRun: boolean
  readonly exec: { signal: AbortSignal; agent?: { id?: string } | undefined }
}

/**
 * 写工具的公共收尾：dry-run → 门禁 → 后台 job → 前台。
 *
 * 五个写工具（setup / assets / loader / config / java-install）的差异只在
 * 「怎么构造 Operation」，剩下的顺序完全一样。抽在一处是因为顺序本身就是
 * 安全约束：先 dry-run 后门禁，意味着没开 allowWrite 时也能拿到计划。
 */
export async function runWrite(
  ctx: Context,
  config: Config,
  opts: WriteRunOptions,
): Promise<ReturnType<typeof asJson>> {
  if (opts.dryRun) {
    return asJson(await collectOperation(opts.op, opts.exec.signal))
  }

  if (config.allowWrite !== true) {
    throw new BlockPilotToolError(
      'WRITE_DISABLED',
      `${opts.tool} 未启用`,
      '把 allowWrite 设为 true',
    )
  }

  const jobs = jobsOf(ctx)
  if (jobs !== undefined && config.background) {
    const jobId = jobs.start({
      kind: opts.kind,
      label: opts.label,
      ...(opts.exec.agent?.id === undefined ? {} : { owner: opts.exec.agent.id }),
      run(job) {
        const controller = new AbortController()
        const done = (async () => {
          try {
            const result = await collectOperation(
              opts.op,
              controller.signal,
              (doneCount, total, label) => {
                job.updateProgress(`${doneCount}/${total} ${label}`)
              },
            )
            return completedOutcome(result)
          } catch (error) {
            return outcomeFromError(error)
          }
        })()
        return { cancel: () => controller.abort(), done }
      },
    })
    return asJson({ kind: 'background', jobId })
  }

  return asJson(await collectOperation(opts.op, opts.exec.signal))
}
