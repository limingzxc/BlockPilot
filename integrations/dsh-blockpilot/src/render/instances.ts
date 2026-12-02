import type { InstanceSummary } from 'blockpilot'

function loaderText(i: InstanceSummary): string {
  if (i.loader.kind === 'vanilla') return `${i.gameVersion} vanilla`
  const version = i.loader.version === 'unknown' ? '' : ` ${i.loader.version}`
  return `${i.gameVersion} ${i.loader.kind}${version}`
}

/** 实例列表的模型侧渲染：一行一个，信息密度优先。 */
export function renderInstances(dir: string, list: readonly InstanceSummary[]): string {
  const lines = [`dir=${dir} instances=${list.length}`]
  if (list.length === 0) {
    lines.push('还没有实例。用 blockpilot_create 新建，或 blockpilot_deploy 装整合包。')
    return lines.join('\n')
  }
  for (const i of list) {
    const lock =
      i.lock === null
        ? 'no-lock'
        : i.lock === 'complete'
          ? 'lock=complete'
          : i.lock === 'incomplete'
            ? 'lock=incomplete'
            : 'lock=corrupt'
    lines.push(
      `  - ${i.id} ${loaderText(i)} mods=${i.enabledMods} disabled=${i.disabledMods} ${lock}`,
    )
  }
  return lines.join('\n')
}
