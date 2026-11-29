import type { Context } from '@deepseek-ai/cordis'

export interface JobHandleLike {
  updateProgress(line: string): void
}

export interface JobOutcomeLike {
  status: 'completed' | 'failed' | 'killed'
  detail?: string
  /** 一次性交给 job_output 的最终结果。 */
  result?: string
}

export interface JobHooksLike {
  cancel(): void
  done: Promise<JobOutcomeLike>
}

export interface JobSpecLike {
  kind: string
  label: string
  /** DSH 只接受会话 id；传 Agent 对象会让 owner 变成 "[object Object]"。 */
  owner?: string
  run(job: JobHandleLike): JobHooksLike
}

export interface JobsServiceLike {
  start(spec: JobSpecLike): string
}

/**
 * 有 `dsh-jobs-local` 时返回注册表；没有时返回 undefined，调用方降级前台。
 * `ctx.get` 不要求 inject，正是为了这种可选依赖。
 */
export function jobsOf(ctx: Context): JobsServiceLike | undefined {
  return ctx.get('jobs') as JobsServiceLike | undefined
}

/**
 * `JobHooks.done` 必须 resolve 成 `JobOutcome`；返回业务结果对象会让
 * `job.status` 变成 undefined，job_output 直接报 “value is not lossless JSON”。
 */
export function completedOutcome(result: unknown): JobOutcomeLike {
  return { status: 'completed', result: JSON.stringify(result) }
}

/** 后台任务失败时也必须 resolve 一个 outcome；reject 会被 DSH 记成生产者违约。 */
export function outcomeFromError(error: unknown): JobOutcomeLike {
  if (error instanceof Error && error.name === 'AbortError') {
    return { status: 'killed', detail: 'cancelled' }
  }
  return { status: 'failed', detail: error instanceof Error ? error.message : String(error) }
}
