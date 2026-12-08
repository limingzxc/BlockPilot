import type { DeployResult, PackTarget } from 'blockpilot'

export interface RemoteDeployPlan {
  readonly kind: 'remote-plan'
  readonly written: false
  readonly instanceId: string
  readonly gameDir: string
  readonly pack: NonNullable<PackTarget['remote']>
  readonly download: NonNullable<PackTarget['download']>
}

export type DeployRenderValue =
  | DeployResult
  | RemoteDeployPlan
  | { kind: 'background'; jobId: string }

/** 部署 / dry-run 的模型侧渲染。 */
export function renderDeploy(value: DeployRenderValue): string {
  if ('kind' in value) {
    if (value.kind === 'remote-plan') {
      return [
        `pack=${value.pack.name} version=${value.pack.versionId} instance=${value.instanceId}`,
        `整合包 ${value.pack.fileName}，${value.download.expectedSize} B`,
        'dry-run：仅查询远程版本，未下载、未写盘。正式执行后读取包内清单并部署。',
      ].join('\n')
    }
    return `后台任务已启动：${value.jobId}。用 job_output 查看进度，job_kill 取消。`
  }

  const lines = [
    `pack=${value.packName} target=${value.gameVersion}/${value.loaderKind} ` +
      `files=${value.files} mods=${value.mods} overridesMods=${value.overridesMods}`,
  ]

  if (value.plan !== undefined) {
    lines.push('dry-run：未下载、未写盘。')
    lines.push(
      `downloads=${value.plan.downloads.length} unresolved=${value.plan.unresolved.length}`,
    )
    for (const item of value.plan.downloads.slice(0, 10)) {
      lines.push(`  - ${item.fileName} ${item.size} B`)
    }
    if (value.plan.downloads.length > 10) {
      lines.push(`… 还有 ${value.plan.downloads.length - 10} 个下载项`)
    }
    for (const item of value.plan.unresolved.slice(0, 5)) {
      lines.push(`  ! ${item.fileName}: ${item.error}`)
    }
    return lines.join('\n')
  }

  lines.push(
    `playable=${value.playableVersionId} downloaded=${value.modsDownloaded} ` +
      `skipped=${value.modsSkipped} failed=${value.failed.length} check=${value.check.verdict}`,
  )
  for (const item of value.failed.slice(0, 5)) {
    lines.push(`  ! ${item.fileName}: ${item.error}`)
  }
  for (const finding of value.check.findings.slice(0, 10)) {
    lines.push(`  [${finding.severity}] ${finding.code}: ${finding.message}`)
  }
  return lines.join('\n')
}
