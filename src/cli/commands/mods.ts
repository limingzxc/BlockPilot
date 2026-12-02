import { INSTANCE, ROOT } from '../command/common-flags.js'
import type { CommandContext } from '../command/context.js'
import { defineCommand } from '../command/define.js'
import { C } from '../output/ansi.js'
import { say } from '../output/stream.js'
import { positionals } from '../shared/args.js'
import { UsageError } from '../shared/errors.js'
import type { ModsDirScan } from '../use-cases/mods.js'
import { instanceMods, toggleInstanceMods } from '../use-cases/mods.js'

/** 超过这个数就不全列：300 个模组刷屏，`--json` 才是给机器的。 */
const RENDER_LIMIT = 60

export const cmdMods = defineCommand({
  name: 'mods',
  positional: '[list|enable|disable] [name...]',
  summary: '列出实例里的模组；`mods enable|disable <name...>` 启停（改名加 .disabled）',
  flags: {
    '--root': ROOT,
    '--instance': INSTANCE,
    '--json': '输出 JSON',
  },
  notes: [
    '禁用 = 改名加 .disabled 后缀，与 HMCL / Prism 一致；手工改名也认',
    '名字是 mods/ 里的文件名，可以省掉 .jar；modId 不等于文件名，按 modId 找请先看列表',
  ],
  run: runMods,
})

const ACTIONS = new Set(['list', 'enable', 'disable'])

export async function runMods(ctx: CommandContext): Promise<number> {
  const args = positionals(ctx)
  const action = args[0] ?? 'list'
  if (!ACTIONS.has(action)) {
    throw new UsageError(
      'BAD_MODS_ACTION',
      `mods 不认识 ${action}`,
      '可用：list / enable / disable',
    )
  }

  const layout = ctx.layout
  if (action === 'list') {
    const scan = instanceMods(ctx)
    if (ctx.has('--json')) {
      say(`${JSON.stringify(scan, null, 2)}\n`)
    } else {
      say(renderMods(scan, layout.gameDir))
    }
    return 0
  }

  const names = args.slice(1)
  if (names.length === 0) {
    throw new UsageError(
      'BAD_MODS_ARGS',
      `mods ${action} 要给至少一个模组名`,
      '例：mods disable sodium.jar iris.jar',
    )
  }

  const enabled = action === 'enable'
  const results = toggleInstanceMods(ctx, names, enabled)
  if (ctx.has('--json')) {
    say(`${JSON.stringify(results, null, 2)}\n`)
    return 0
  }

  say('\n')
  for (const r of results) {
    const state = r.enabled ? '启用' : '禁用'
    if (r.changed) {
      say(`  ${C.green}已${state}${C.reset}  ${r.file}\n`)
    } else {
      say(`  ${C.dim}本来就是${state}${C.reset}  ${r.file}\n`)
    }
  }
  const changed = results.filter((r) => r.changed).length
  say(`\n  ${C.dim}改动 ${changed} 个 · 未变 ${results.length - changed} 个${C.reset}\n\n`)
  return 0
}

export function renderMods(scan: ModsDirScan, gameDir: string): string {
  const lines: string[] = ['']
  lines.push(`${C.bold}BlockPilot mods${C.reset}  ${C.dim}${gameDir}${C.reset}`)
  lines.push('')

  if (scan.dir === null) {
    lines.push(`  ${C.yellow}没有 mods 目录${C.reset}`)
    lines.push(`  ${C.dim}先 deploy 一个整合包，或手动建一个 mods/ 目录${C.reset}`)
    lines.push('')
    return lines.join('\n')
  }

  lines.push(
    `  ${C.green}启用 ${scan.enabled.length}${C.reset}  ${C.dim}禁用 ${scan.disabled.length}${C.reset}`,
  )
  lines.push('')

  for (const name of scan.enabled.slice(0, RENDER_LIMIT)) lines.push(`  ${name}`)
  if (scan.enabled.length > RENDER_LIMIT) {
    lines.push(
      `  ${C.dim}…还有 ${scan.enabled.length - RENDER_LIMIT} 个，用 --json 看全部${C.reset}`,
    )
  }

  if (scan.disabled.length > 0) {
    if (scan.enabled.length > 0) lines.push('')
    for (const name of scan.disabled.slice(0, RENDER_LIMIT)) {
      lines.push(`  ${C.dim}${name}${C.reset}  ${C.yellow}已禁用${C.reset}`)
    }
    if (scan.disabled.length > RENDER_LIMIT) {
      lines.push(`  ${C.dim}…还有 ${scan.disabled.length - RENDER_LIMIT} 个${C.reset}`)
    }
  }

  lines.push('')
  return lines.join('\n')
}
