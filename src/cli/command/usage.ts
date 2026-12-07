/**
 * 用法文本：从命令声明派生，不再维护第二份名单。
 *
 * 结构：用法 → 通用 flag → 共享概念（`<target>`）→ 每条命令的说明与自己的 flag。
 * 通用 flag 只解释一次：`--root` 出现在十条命令里，逐个重复只会把帮助撑长。
 */

import { VERSION } from '../../core/version-info.js'
import type { Command } from './define.js'
import type { FlagSpec } from './flags.js'

function label(flag: string, f: FlagSpec): string {
  const text = f.takesValue ? `${flag} ${f.value ?? ''}` : flag
  return f.required === true ? text : `[${text}]`
}

function pad(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length)
}

/** 帮助首行。带上版本号：贴 bug 的人不用再去 `npm ls -g` 反查。 */
function header(): string {
  return `BlockPilot ${VERSION} — AI-drivable launcher core`
}

/** 一组 flag 的对齐行。 */
function flagRows(entries: readonly (readonly [string, FlagSpec])[]): string[] {
  const rows = entries.map(([flag, f]) => ({
    label: f.takesValue ? `${flag} ${f.value ?? ''}` : flag,
    help: f.help ?? '',
  }))
  const width = Math.max(...rows.map((r) => r.label.length))
  return rows.map((r) => `${pad(r.label, width)}  ${r.help}`)
}

/** 用法总览里的一行。 */
export function synopsis(c: Command): string {
  const parts = [`blockpilot ${c.name}`]
  if (c.positional !== undefined) parts.push(c.positional)
  for (const [flag, f] of Object.entries(c.flags)) parts.push(label(flag, f))
  return parts.join(' ')
}

/**
 * 单条子命令的 `--help`。
 *
 * 以前 `blockpilot preflight --help` 打的是全局总览，于是「这条命令有没有
 * 某个参数」只能靠翻源码——issue #23 里用户就是这样去 grep `dist/cli` 的。
 * 通用 flag 只列名字，解释仍在全局帮助里（同一条 flag 解释两遍只会两边漂移）。
 */
export function commandUsageText(c: Command): string {
  const lines: string[] = []
  lines.push(header())
  lines.push('')
  lines.push(`  用法：${synopsis(c)}`)
  lines.push(`  ${c.summary}`)
  lines.push('')

  const own = Object.entries(c.flags).filter(([, f]) => f.common !== true)
  if (own.length > 0) {
    lines.push('  参数：')
    for (const row of flagRows(own)) lines.push(`    ${row}`)
    lines.push('')
  }
  const common = Object.entries(c.flags)
    .filter(([, f]) => f.common === true)
    .map(([flag]) => flag)
  if (common.length > 0) {
    lines.push(`  通用参数：${common.join(' ')}（说明见 blockpilot --help）`)
    lines.push('')
  }
  for (const note of c.notes ?? []) lines.push(`  ${note}`)
  return lines.join('\n')
}

/** `--help` 的全文。 */
export function usageText(commands: readonly Command[]): string {
  const lines: string[] = []
  lines.push(header())
  lines.push('')
  lines.push('  用法：blockpilot <命令> [位置参数] [flag]')
  lines.push('')

  // 通用 flag：按第一次出现的顺序去重
  const common = new Map<string, FlagSpec>()
  for (const c of commands) {
    for (const [flag, f] of Object.entries(c.flags)) {
      if (f.common === true && !common.has(flag)) common.set(flag, f)
    }
  }
  const commonRows = [...common.entries()].map(([flag, f]) => ({
    label: f.takesValue ? `${flag} ${f.value ?? ''}` : flag,
    help: f.help ?? '',
  }))
  // 全局开关排在最前：查版本、走代理、切事件流，都不属于任何子命令
  commonRows.unshift({
    label: '-v, --version',
    help: '打印版本号（裸版本号，便于脚本取用）',
  })
  commonRows.push({
    label: '--proxy <url>',
    help: '走 HTTP 代理（也读 HTTPS_PROXY 环境变量），影响元数据、下载与 installer',
  })
  commonRows.push({
    label: '--events',
    help: '输出 ndjson 事件流（每行一个事件，最后一行是 exit code），不混入人类文本',
  })

  lines.push('  通用：')
  {
    const width = Math.max(...commonRows.map((r) => r.label.length))
    for (const row of commonRows) lines.push(`    ${pad(row.label, width)}  ${row.help}`)
  }
  lines.push('')
  lines.push('  <target>  .mrpack / CurseForge 的 zip（带 manifest.json），或实例目录')
  lines.push('            （MultiMC/Prism 实例、裸 .minecraft、任何带 mods/ 的目录）')
  lines.push('')

  for (const c of commands) {
    lines.push(`  ${synopsis(c)}`)
    lines.push(`      ${c.summary}`)

    const own = Object.entries(c.flags).filter(([, f]) => f.common !== true)
    for (const row of flagRows(own)) lines.push(`      ${row}`)
    for (const note of c.notes ?? []) lines.push(`      ${note}`)
    lines.push('')
  }

  return lines.join('\n')
}
