import type { UpdateCheckResult } from 'blockpilot'

/** 更新检查的模型侧渲染。只检查，不应用。 */
export function renderUpdate(result: UpdateCheckResult): string {
  const lines = [
    `checked=${result.checked} upToDate=${result.upToDate} ` +
      `skipped=${result.skipped} updates=${result.updates.length} failed=${result.failed.length}`,
  ]

  if (result.updates.length === 0) {
    lines.push('没有可更新的模组。')
  } else {
    for (const update of result.updates.slice(0, 20)) {
      lines.push(
        `  - ${update.name} ${update.from} -> ${update.to} ` +
          `(${update.source}) file=${update.fileName}`,
      )
    }
    if (result.updates.length > 20) {
      lines.push(`… 还有 ${result.updates.length - 20} 条，见结构化结果`)
    }
  }

  if (result.failed.length > 0) {
    lines.push('查询失败的条目:')
    for (const failure of result.failed.slice(0, 5)) {
      lines.push(`  - ${failure.path}: ${failure.error}`)
    }
    if (result.failed.length > 5) {
      lines.push(`… 还有 ${result.failed.length - 5} 条`)
    }
  }
  return lines.join('\n')
}
