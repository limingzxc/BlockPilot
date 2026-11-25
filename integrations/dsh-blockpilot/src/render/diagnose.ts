import type { DiagResult } from 'blockpilot'

/** 崩溃诊断的模型侧渲染。culprits 为空时必须明确说“定位不到”。 */
export function renderDiagnose(result: DiagResult): string {
  const lines = [
    `verdict=${result.verdict} format=${result.format} lines=${result.lineCount} frames=${result.frameCount}`,
  ]

  if (result.primary !== null) {
    lines.push(`primary: ${result.primary.kind} @line ${result.primary.line}`)
    lines.push(`  message: ${result.primary.message}`)
    lines.push(`  hint: ${result.primary.hint}`)
  } else {
    lines.push('primary: 无')
  }

  if (result.culprits.length === 0) {
    lines.push('culprits: 无（不要凭印象猜模组名）')
    for (const note of result.attributionNotes) lines.push(`  note: ${note}`)
  } else {
    lines.push('culprits（按证据强度排序）:')
    for (const culprit of result.culprits.slice(0, 5)) {
      const who = culprit.name === undefined ? culprit.modId : `${culprit.name} / ${culprit.modId}`
      lines.push(
        `  - ${who} ${culprit.version ?? ''} file=${culprit.fileName} ` +
          `frames=${culprit.frames} score=${culprit.score}`,
      )
      lines.push(`    reasons: ${culprit.reasons.join(' | ')}`)
      lines.push(`    frame: ${culprit.sampleFrame}`)
    }
  }

  const others = result.signals.filter((signal) => signal !== result.primary)
  if (others.length > 0) {
    lines.push('其他线索（可能是连锁反应）:')
    for (const signal of others.slice(0, 5)) {
      lines.push(`  - ${signal.kind} @line ${signal.line}: ${signal.hint}`)
    }
  }

  return lines.join('\n')
}
