import type { InstanceConfig } from 'blockpilot'

/**
 * 写工具的通用渲染。
 *
 * setup / assets / loader / java-install 的结果形状不同，但模型和人都只关心
 * 三件事：跑没跑、下没下完、有没有失败。后台 job 只回一个 jobId，也要说清楚
 * 「去 job_output 看进度」，否则用户会以为没开始。
 */
export function renderWriteResult(value: unknown): string {
  const v = value as Record<string, unknown> | null
  if (v === null || typeof v !== 'object') return String(value)

  if (v.kind === 'background' && typeof v.jobId === 'string') {
    return `已在后台启动，jobId=${v.jobId}\n用 job_output 看进度，可以中途取消。`
  }

  const lines: string[] = []
  if (typeof v.versionId === 'string') lines.push(`版本      ${v.versionId}`)
  if (typeof v.java === 'object' && v.java !== null) {
    const java = v.java as { path?: string; major?: number }
    if (java.path !== undefined) lines.push(`Java      ${java.path}${major(java.major)}`)
  }
  if (typeof v.total === 'number') {
    lines.push(`文件      ${v.total} 个，下载 ${num(v.downloaded)}，跳过 ${num(v.skipped)}`)
  }
  if (typeof v.nativesExtracted === 'number') lines.push(`natives   ${v.nativesExtracted} 个`)
  if (typeof v.bytes === 'number') lines.push(`大小      ${humanBytes(v.bytes)}`)
  if (v.skipped === true) lines.push('已存在，没有重复下载')

  const failed = v.failed
  if (Array.isArray(failed) && failed.length > 0) {
    lines.push('', `失败 ${failed.length} 个：`)
    for (const item of failed.slice(0, 8) as { fileName?: string; error?: string }[]) {
      lines.push(`  ${item.fileName ?? '?'}  ${item.error ?? ''}`)
    }
    if (failed.length > 8) lines.push(`  …还有 ${failed.length - 8} 个`)
  } else if (lines.length > 0) {
    lines.push('', '没有失败项')
  }

  return lines.length === 0 ? JSON.stringify(value) : lines.join('\n')
}

/** config 工具的渲染：把改动前后并排说清楚。 */
export function renderConfigChange(value: unknown): string {
  const v = value as {
    path?: string
    before?: InstanceConfig
    config?: InstanceConfig
    written?: boolean
  }
  const lines: string[] = []
  if (v.path !== undefined) lines.push(`配置      ${v.path}`, '')
  const before = v.before ?? { version: 1 }
  const after = v.config ?? before
  const rows: [string, string, string][] = [
    ['memory', describeMemory(before), describeMemory(after)],
    ['java', before.javaPath ?? '未设置', after.javaPath ?? '未设置'],
    ['jvmArgs', before.jvmArgs?.join(' ') ?? '无', after.jvmArgs?.join(' ') ?? '无'],
  ]
  for (const [key, old, next] of rows) {
    lines.push(`  ${key.padEnd(8)} ${old}${old === next ? '' : `  →  ${next}`}`)
  }
  lines.push('', v.written === true ? '已写入' : '未写入（只读或 dry-run）')
  return lines.join('\n')
}

function describeMemory(c: InstanceConfig): string {
  return c.memoryMiB === undefined ? '未设置' : `${c.memoryMiB} MB`
}

function num(v: unknown): string {
  return typeof v === 'number' ? String(v) : '0'
}

function major(v: number | undefined): string {
  return v === undefined ? '' : `  (Java ${v})`
}

function humanBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i += 1
  }
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}
