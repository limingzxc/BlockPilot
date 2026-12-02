import { runHint } from '../../core/hints.js'
import { CHINA, INSTANCE, ROOT } from '../command/common-flags.js'
import type { CommandContext } from '../command/context.js'
import { defineCommand } from '../command/define.js'
import { consume } from '../consume/index.js'
import { C } from '../output/ansi.js'
import { say } from '../output/stream.js'
import { downloadRenderer } from '../render/download.js'
import { renderJavaFailure } from '../render/java.js'
import { positional } from '../shared/args.js'
import { UsageError } from '../shared/errors.js'
import { instanceConfig, newInstance } from '../use-cases/instance.js'
import { pickJava } from '../use-cases/java.js'
import { loaderKindOf, loaderNeedsJava } from '../use-cases/loader.js'

export const cmdCreate = defineCommand({
  name: 'create',
  positional: '<mc>',
  summary: '新建一个能跑的实例：装原版 + 加载器；整合包请用 deploy',
  flags: {
    '--root': ROOT,
    '--instance': INSTANCE,
    '--loader': {
      takesValue: true,
      value: '<kind>',
      help: 'vanilla / fabric / quilt / forge / neoforge，缺省 vanilla',
    },
    '--loader-version': {
      takesValue: true,
      value: '<ver>',
      help: '加载器版本；缺省取最新兼容版',
    },
    '--java': { takesValue: true, value: '<path>', help: 'Forge / NeoForge 跑 installer 用' },
    '--china': CHINA,
    '--json': '输出 JSON',
  },
  notes: [
    '等价于 setup + <loader> 两条命令，只是少一次敲',
    '实例已存在时报 INSTANCE_EXISTS；想再要一份用 clone',
  ],
  run: runCreate,
})

export function renderCreate(
  r: {
    readonly instanceId: string
    readonly gameVersion: string
    readonly playableVersionId: string
  },
  root: string,
): string {
  const lines: string[] = ['']
  lines.push(`  ${C.green}实例就绪${C.reset}  ${r.instanceId}  ${C.dim}${r.gameVersion}${C.reset}`)
  lines.push(`\n  ${C.bold}启动${C.reset}  ${runHint(r.playableVersionId, root, r.instanceId)}`)
  lines.push('')
  return lines.join('\n')
}

export async function runCreate(ctx: CommandContext): Promise<number> {
  const gameVersion = positional(ctx)
  if (gameVersion === undefined) {
    ctx.usage()
    return 1
  }

  const kind = loaderKindOf(ctx.value('--loader'))
  if (kind === undefined) {
    throw new UsageError(
      'BAD_LOADER',
      `不认识的加载器：${ctx.value('--loader') ?? ''}`,
      '可用：vanilla / fabric / quilt / forge / neoforge',
    )
  }

  const layout = ctx.layout
  const loaderVersion = ctx.value('--loader-version')
  const asJson = ctx.has('--json')

  // `--json` 时 stdout 只留一个 JSON：介绍行会把管道喂给 jq 的人坑掉
  if (!asJson) {
    say('\n')
    say(`  ${C.dim}新建实例${C.reset}  ${layout.instanceId} → ${layout.gameDir}\n`)
    say(`  ${C.dim}${gameVersion} + ${kind}${C.reset}\n\n`)
  }

  // Forge / NeoForge 要先有 JVM 才能跑 installer；其余加载器不需要
  let java: string | undefined
  if (loaderNeedsJava(kind)) {
    const picked = await pickJava(
      gameVersion,
      layout,
      ctx.signal,
      ctx.value('--java') ?? instanceConfig(ctx).javaPath,
    )
    if (!picked.ok) {
      renderJavaFailure(picked)
      return 1
    }
    java = picked.path
  }

  const downloads = downloadRenderer(
    { ok: 'setup.ok', cached: 'setup.cached', failed: 'setup.failed' },
    { label: '下载', quiet: true },
  )

  return consume(
    newInstance(ctx, {
      gameVersion,
      loader: { kind, version: loaderVersion ?? 'latest' },
      ...(java === undefined ? {} : { java }),
    }),
    {
      progress: downloads.progress,
      log: downloads.log,
      exitCode: () => 0,
      result: (r) => {
        if (asJson) say(`${JSON.stringify(r, null, 2)}\n`)
        else say(renderCreate(r, layout.root))
      },
    },
    ctx.signal,
  )
}
