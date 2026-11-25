import { basename } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createDeploy } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot, assertReadableTarget } from '../adapter/guard.js'
import { jobsOf } from '../adapter/jobs.js'
import { asJson } from '../adapter/json.js'
import { collectOperation } from '../adapter/operation.js'
import type { Config } from '../config.js'
import { hostFor, layoutFor, sourcesFor } from '../context.js'
import type { DeployRenderValue } from '../render/deploy.js'
import { renderDeploy } from '../render/deploy.js'

export function registerDeploy(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_deploy',
      description:
        '安装 Minecraft 整合包（.mrpack / CurseForge .zip）。会下载并写盘，默认需要审批。\n' +
        'dryRun=true 只返回下载计划，不下载、不写盘；正式执行在后台 job 里跑，' +
        '用 job_output 看进度。',
      parameters: {
        packPath: {
          type: 'string',
          required: true,
          description: '整合包文件的绝对路径（.mrpack / .zip）',
        },
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        dryRun: { type: 'boolean', description: '只返回安装计划，不下载、不写盘' },
        overwriteOverrides: {
          type: 'boolean',
          description: '重跑时覆盖 overrides 里已存在的文件',
        },
        allowHosts: {
          type: 'array',
          items: { type: 'string' },
          description: 'mrpack 清单额外放行的下载域名',
        },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [
          { type: 'text', text: renderDeploy(value as unknown as DeployRenderValue) },
        ],
      },
      isConcurrencySafe: () => false,
      async execute(args, exec) {
        const packPath = assertReadableTarget(args.packPath)
        const layout = layoutFor(config, args.root, args.instance)
        assertInsideRoot(layout.gameDir, layout.root)

        const sources = sourcesFor(config)
        const host = await hostFor(config)
        const dryRun = args.dryRun === true

        const op = createDeploy({
          packPath,
          layout,
          mirror: config.china,
          curseforge: sources.curseforge,
          overwriteOverrides: args.overwriteOverrides === true,
          dryRun,
          ...(config.java === undefined ? {} : { java: config.java }),
          ...(config.proxy === undefined ? {} : { proxy: config.proxy }),
          ...(args.allowHosts === undefined ? {} : { allowHosts: args.allowHosts }),
          ...(host === undefined ? {} : { host }),
        })

        if (dryRun) {
          return asJson(await collectOperation(op, exec.signal))
        }

        if (config.allowWrite !== true) {
          throw new BlockPilotToolError(
            'WRITE_DISABLED',
            'blockpilot_deploy 未启用',
            '把 allowWrite 设为 true',
          )
        }

        const jobs = jobsOf(ctx)
        if (jobs !== undefined && config.background) {
          const jobId = jobs.start({
            kind: 'blockpilot-deploy',
            label: `deploy ${basename(packPath)} -> ${layout.instanceId}`,
            owner: exec.agent,
            run(job) {
              const controller = new AbortController()
              const done = (async () => {
                try {
                  const result = await collectOperation(
                    op,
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

        return asJson(await collectOperation(op, exec.signal))
      },
    }),
  )
}
