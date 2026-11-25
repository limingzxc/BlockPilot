import type { LogEntry } from 'blockpilot'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** 日志列表的模型侧渲染。 */
export function renderLogs(dir: string, logs: readonly LogEntry[]): string {
  const lines = [`dir=${dir} logs=${logs.length}`]
  if (logs.length === 0) {
    lines.push('还没有日志。跑一次游戏就会产生。')
    return lines.join('\n')
  }
  for (const log of logs) {
    const tag = log.native ? '[游戏原生] ' : ''
    lines.push(
      `  - ${tag}${log.name} ${formatBytes(log.size)} ${new Date(log.mtime).toISOString()}`,
    )
  }
  return lines.join('\n')
}
