import type { PreflightReport } from 'blockpilot'

/** 模型侧渲染：信息密度优先，不追求好看。 */
export function renderPreflight(report: PreflightReport, maxFindings: number): string {
  const target =
    report.target === undefined
      ? ''
      : ` target=${report.target.gameVersion}/${report.target.loader.kind}`
  const head =
    `verdict=${report.verdict} mods=${report.stats.mods} ` +
    `resolved=${report.stats.resolved} unresolved=${report.stats.unresolved}${target}`

  const lines = [head]
  if (report.verdict === 'unknown') {
    lines.push('注意：unknown 不等于 ok；有模组没能校验，不要对用户说“没问题”。')
  }
  if (report.findings.length === 0) {
    lines.push('无问题。')
    return lines.join('\n')
  }

  const limit = Math.max(1, maxFindings)
  for (const finding of report.findings.slice(0, limit)) {
    const parts = [`[${finding.severity}] ${finding.code}: ${finding.message}`]
    if (finding.hint !== undefined) parts.push(`  hint: ${finding.hint}`)
    if (finding.subject !== undefined) parts.push(`  subject: ${finding.subject}`)
    lines.push(parts.join('\n'))
  }
  if (report.findings.length > limit) {
    lines.push(`… 还有 ${report.findings.length - limit} 条，见结构化结果`)
  }
  return lines.join('\n')
}
