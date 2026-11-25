import { mkdirSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createInstaller, createPreflight } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot, assertReadableTarget } from '../adapter/guard.js'
import { jobsOf } from '../adapter/jobs.js'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { hostFor, layoutFor, sourcesFor } from '../context.js'
import type { InstallRenderValue } from '../render/install.js'
import { renderInstall } from '../render/install.js'

export function registerInstall(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_install',
      description:
        '先预检整合包，再把缺失依赖下载到实例 mods/。会写盘，默认需要审批。\n' +
        'dryRun=true 只返回补装计划；未验证依赖默认不装，includeUnverified=true 才装。',
      parameters: {
        packPath: {
          type: 'string',
          required: true,
          description: '整合包文件或实例目录的绝对路径',
        },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        modsDir: { type: 'string', description: '补装到哪个 mods 目录；缺省用实例的 mods/' },
        includeUnverified: {
          type: 'boolean',
          description: '连未验证的依赖一起装（默认只装 verified）',
        },
        dryRun: { type: 'boolean', description: '只返回补装计划，不下载' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [
          { type: 'text', text: renderInstall(value as unknown as InstallRenderValue) },
        ],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        const packPath = assertReadableTarget(args.packPath)
        const layout = layoutFor(config, args.root, args.instance)
        const modsDir =
          args.modsDir === undefined || args.modsDir === '' ? layout.mods : resolve(args.modsDir)
        assertInsideRoot(modsDir, layout.root)

        const sources = sourcesFor(config)
        const host = await hostFor(config)
        const preflight = createPreflight({
          target: packPath,
          source: sources.modrinth,
          curseforge: sources.curseforge,
          ...(host === undefined ? {} : { host }),
        })
        const report = await collectOperation(preflight, exec.signal)

        const installs = report.plan.installs.filter(
          (item) => args.includeUnverified === true || item.confidence === 'verified',
        )
        const heldBack = report.plan.installs.length - installs.length
        const totalBytes = installs.reduce((sum, item) => sum + item.size, 0)
        const plan = { installs, manual: report.plan.manual }

        if (args.dryRun === true || installs.length === 0) {
          return asJson({ plan, totalBytes, heldBack })
        }

        if (config.allowWrite !== true) {
          throw new BlockPilotToolError(
            'WRITE_DISABLED',
            'blockpilot_install 未启用',
            '把 allowWrite 设为 true',
          )
        }

        mkdirSync(modsDir, { recursive: true })
        const installer = createInstaller({
          plan,
          modsDir,
          concurrency: config.concurrency,
        })

        const jobs = jobsOf(ctx)
        if (jobs !== undefined && config.background) {
          const jobId = jobs.start({
            kind: 'blockpilot-install',
            label: `install ${basename(packPath)} -> ${modsDir}`,
            owner: exec.agent,
            run(job) {
              const controller = new AbortController()
              const done = (async () => {
                try {
                  const result = await collectOperation(
                    installer,
                    controller.signal,
                    (doneCount, total, label) => {
                      job.updateProgress(`${doneCount}/${total} ${label}`)
                    },
                  )
                  job.append(JSON.stringify(result))
                  return result
                } catch (error) {
                  job.append(`failed: ${error instanceof Error ? error.message : String(error)}`)
                  throw error
                }
              })()
              return { cancel: () => controller.abort(), done }
            },
          })
          return asJson({ kind: 'background', jobId })
        }

        return asJson(await collectOperation(installer, exec.signal))
      },
    }),
  )
}
