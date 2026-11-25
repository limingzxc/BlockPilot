import type { InstallResult } from 'blockpilot'

export interface InstallPlanValue {
  readonly plan: {
    readonly installs: readonly {
      readonly fileName: string
      readonly size: number
      readonly confidence: string
    }[]
    readonly manual: readonly unknown[]
  }
  readonly totalBytes: number
  readonly heldBack: number
}

export type InstallRenderValue =
  | InstallResult
  | InstallPlanValue
  | { kind: 'background'; jobId: string }

/** 补装 / dry-run 的模型侧渲染。 */
export function renderInstall(value: InstallRenderValue): string {
  if ('kind' in value) {
    return `后台任务已启动：${value.jobId}。用 job_output 查看进度，job_kill 取消。`
  }

  if ('downloaded' in value) {
    const lines = [
      `downloaded=${value.downloaded.length} failed=${value.failed.length} ` +
        `bytes=${value.totalBytes} dir=${value.installedDir}`,
    ]
    for (const item of value.failed.slice(0, 5)) {
      lines.push(`  ! ${item.fileName}: ${item.error}`)
    }
    return lines.join('\n')
  }

  const lines = [
    `dry-run：installs=${value.plan.installs.length} manual=${value.plan.manual.length} ` +
      `heldBack=${value.heldBack} bytes=${value.totalBytes}`,
  ]
  for (const item of value.plan.installs.slice(0, 10)) {
    lines.push(`  - ${item.fileName} ${item.size} B (${item.confidence})`)
  }
  if (value.plan.installs.length > 10) {
    lines.push(`… 还有 ${value.plan.installs.length - 10} 个`)
  }
  return lines.join('\n')
}
