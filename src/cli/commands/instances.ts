import { ROOT } from '../command/common-flags.js'
import type { CommandContext } from '../command/context.js'
import { defineCommand } from '../command/define.js'
import { C } from '../output/ansi.js'
import { say } from '../output/stream.js'
import type { InstanceSummary, LockState } from '../use-cases/instance.js'
import { instanceSummaries, instancesDir } from '../use-cases/instance.js'

export const cmdInstances = defineCommand({
  name: 'instances',
  summary: '列出实例：版本、加载器、模组数、上次部署是否完整',
  flags: {
    '--root': ROOT,
    '--json': '输出 JSON',
  },
  notes: ['不读 jar、不联网：只看目录名、mmc-pack.json、mods/ 与 lock.json'],
  run: runInstances,
})

const LOCK_LABEL: Record<Exclude<LockState, null>, string> = {
  complete: `${C.green}清单完整${C.reset}`,
  incomplete: `${C.yellow}上次没装完${C.reset}`,
  corrupt: `${C.red}清单损坏${C.reset}`,
}

function loaderLabel(i: InstanceSummary): string {
  if (i.loader.kind === 'vanilla') {
    return i.gameVersion === 'unknown' ? `${C.dim}未知版本${C.reset}` : `${i.gameVersion} 原版`
  }
  const version = i.loader.version === 'unknown' ? '' : ` ${i.loader.version}`
  return `${i.gameVersion} + ${i.loader.kind}${version}`
}

function modsLabel(i: InstanceSummary): string {
  const total = i.enabledMods + i.disabledMods
  if (total === 0) return `${C.dim}无模组${C.reset}`
  const disabled = i.disabledMods === 0 ? '' : `${C.dim}（禁用 ${i.disabledMods}）${C.reset}`
  return `模组 ${i.enabledMods}${disabled}`
}

function agoLabel(updatedAt: number): string {
  if (updatedAt === 0) return ''
  const minutes = Math.round((Date.now() - updatedAt) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} 小时前`
  return `${Math.round(minutes / (60 * 24))} 天前`
}

export function renderInstances(list: readonly InstanceSummary[], root: string): string {
  const lines: string[] = ['']
  lines.push(`${C.bold}BlockPilot 实例${C.reset}  ${C.dim}${instancesDir(root)}${C.reset}`)
  lines.push('')

  if (list.length === 0) {
    lines.push(`  ${C.dim}还没有实例。${C.reset}`)
    lines.push(`  ${C.dim}deploy 一个整合包，或 setup 一个版本。${C.reset}`)
    lines.push('')
    return lines.join('\n')
  }

  const width = Math.max(...list.map((i) => i.id.length))
  for (const i of list) {
    const id = i.id.padEnd(width)
    const lock = i.lock === null ? `${C.dim}无清单${C.reset}` : LOCK_LABEL[i.lock]
    const ago = agoLabel(i.updatedAt)
    lines.push(
      `  ${id}  ${loaderLabel(i)}  ${modsLabel(i)}  ${lock}` +
        (ago === '' ? '' : `  ${C.dim}${ago}${C.reset}`),
    )
  }
  lines.push('')
  lines.push(`  ${C.dim}共 ${list.length} 个实例${C.reset}`)
  lines.push('')
  return lines.join('\n')
}

export async function runInstances(ctx: CommandContext): Promise<number> {
  const list = instanceSummaries(ctx)
  if (ctx.has('--json')) {
    say(`${JSON.stringify(list, null, 2)}\n`)
  } else {
    say(renderInstances(list, ctx.root))
  }
  return 0
}
