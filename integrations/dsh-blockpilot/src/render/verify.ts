import type { VerifyResult } from 'blockpilot'

/** 实例校验的模型侧渲染。 */
export function renderVerify(result: VerifyResult): string {
  const loader = `${result.lock.target.loader.kind} ${result.lock.target.loader.version}`
  const lines = [
    `okAll=${result.okAll} checked=${result.checked} ok=${result.ok} ` +
      `issues=${result.issues.length} pack=${result.lock.pack.name} ` +
      `target=${result.lock.target.gameVersion}/${loader}`,
  ]

  if (result.issues.length === 0) {
    lines.push('所有文件都在，哈希一致。')
    return lines.join('\n')
  }

  for (const issue of result.issues.slice(0, 20)) {
    lines.push(`  - ${issue.reason}: ${issue.path}`)
  }
  if (result.issues.length > 20) {
    lines.push(`… 还有 ${result.issues.length - 20} 条，见结构化结果`)
  }
  return lines.join('\n')
}
