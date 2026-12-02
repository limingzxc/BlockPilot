import { ROOT } from '../command/common-flags.js'
import type { CommandContext } from '../command/context.js'
import { defineCommand } from '../command/define.js'
import { consume } from '../consume/index.js'
import { C, humanBytes } from '../output/ansi.js'
import { say } from '../output/stream.js'
import { positionals } from '../shared/args.js'
import type { CloneResult } from '../use-cases/instance.js'
import { cloneInstance } from '../use-cases/instance.js'

export const cmdClone = defineCommand({
  name: 'clone',
  positional: '<from> <to>',
  summary: '复制一个实例；默认跳过 saves / logs / crash-reports / natives',
  flags: {
    '--root': ROOT,
    '--json': '输出 JSON',
  },
  notes: [
    'lock.json 用相对路径，复制过去 verify 仍然有效',
    '存档不复制：saves 是玩家数据，不是实例配置',
    '目标实例已存在时报 INSTANCE_EXISTS，不覆盖',
  ],
  run: runClone,
})

export function renderClone(r: CloneResult): string {
  const lines: string[] = ['']
  lines.push(`  ${C.green}已克隆${C.reset}  ${r.from} → ${r.to}`)
  lines.push(`  ${C.dim}${r.dir}${C.reset}`)
  lines.push(`  ${C.dim}${r.files} 个文件 · ${humanBytes(r.bytes)}${C.reset}`)
  if (r.skipped.length > 0) {
    lines.push(`  ${C.dim}未复制：${r.skipped.join(' · ')}${C.reset}`)
  }
  lines.push('')
  return lines.join('\n')
}

export async function runClone(ctx: CommandContext): Promise<number> {
  const [from, to, ...rest] = positionals(ctx)
  if (from === undefined || to === undefined || rest.length > 0) {
    ctx.usage()
    return 1
  }

  return consume(
    cloneInstance(ctx, from, to),
    {
      progress: () => {},
      log: () => {},
      exitCode: () => 0,
      result: (r) => {
        if (ctx.has('--json')) say(`${JSON.stringify(r, null, 2)}\n`)
        else say(renderClone(r))
      },
    },
    ctx.signal,
  )
}
