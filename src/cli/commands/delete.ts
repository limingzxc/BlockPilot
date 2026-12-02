import { ROOT } from '../command/common-flags.js'
import type { CommandContext } from '../command/context.js'
import { defineCommand } from '../command/define.js'
import { C, humanBytes } from '../output/ansi.js'
import { say } from '../output/stream.js'
import { positional } from '../shared/args.js'
import type { InstanceFootprint } from '../use-cases/instance.js'
import { deleteInstance, previewInstance } from '../use-cases/instance.js'

export const cmdDelete = defineCommand({
  name: 'delete',
  positional: '<name>',
  summary: '删除一个实例目录（不可回滚）；必须加 --yes',
  flags: {
    '--root': ROOT,
    '--yes': '确认删除；不加只报告体积，不动磁盘',
  },
  notes: [
    '只删 <root>/instances/<name> 这一个目录，共享的 assets / libraries / versions 不动',
    '不进 MCP / DSH：删除不可回滚，AI 侧没有「用户盯着看」这一步',
  ],
  run: runDelete,
})

function footprintText(f: InstanceFootprint): string {
  return `${f.files} 个文件 · ${humanBytes(f.bytes)}`
}

export async function runDelete(ctx: CommandContext): Promise<number> {
  const name = positional(ctx)
  if (name === undefined) {
    ctx.usage()
    return 1
  }

  const preview = previewInstance(ctx.root, name)

  say('\n')
  say(`  ${C.bold}将删除${C.reset}  ${preview.dir}\n`)
  say(`  ${C.dim}${footprintText(preview)}${C.reset}\n`)

  if (!ctx.has('--yes')) {
    say(`\n  ${C.yellow}没有 --yes，什么都没删${C.reset}\n`)
    say(`  ${C.dim}确认要删就重跑：delete ${name} --yes${C.reset}\n\n`)
    return 1
  }

  const done = deleteInstance(ctx.root, name)
  say(`\n  ${C.green}已删除${C.reset}  ${footprintText(done)}\n\n`)
  return 0
}
