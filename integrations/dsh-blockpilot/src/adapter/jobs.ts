import type { Context } from '@deepseek-ai/cordis'

export interface JobHandleLike {
  append(text: string, options?: unknown): void
  updateProgress(line: string): void
}

export interface JobHooksLike {
  cancel(): void
  done: Promise<unknown>
}

export interface JobSpecLike {
  kind: string
  label: string
  owner?: unknown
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
