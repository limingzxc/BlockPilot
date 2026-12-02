import type { ModsDirScan } from 'blockpilot'

/** mods 目录的模型侧渲染。禁用项单独标出来，别让模型以为文件丢了。 */
export function renderMods(dir: string | null, scan: ModsDirScan): string {
  const head = `dir=${dir ?? 'none'} enabled=${scan.enabled.length} disabled=${scan.disabled.length}`
  if (dir === null) return `${head}\n没有 mods 目录：先 deploy 整合包，或 create 一个实例。`
  const lines = [head]
  for (const name of scan.enabled) lines.push(`  - [on]  ${name}`)
  for (const name of scan.disabled) lines.push(`  - [off] ${name}`)
  return lines.join('\n')
}
