import { basename } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { DeployResult, Operation } from 'blockpilot'
import { createDeploy, isBlockPilotError, Op, pickSources, resolvePackTarget } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot, assertReadableTarget } from '../adapter/guard.js'
import { runWrite } from '../adapter/write.js'
import type { Config } from '../config.js'
import { hostFor, layoutFor, sourcesFor } from '../context.js'
import type { DeployRenderValue, RemoteDeployPlan } from '../render/deploy.js'
import { renderDeploy } from '../render/deploy.js'

export function registerDeploy(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_deploy',
      description:
        '安装 Minecraft 整合包（本地 .mrpack / CurseForge .zip，或 Modrinth slug）。会下载并写盘，默认需要审批。\n' +
        'dryRun=true 不下载、不写盘；远程 slug 仅查询版本和包大小，本地包返回完整下载计划。正式执行在后台 job 里跑，' +
        '用 job_output 看进度。',
      parameters: {
        packPath: {
          type: 'string',
          required: true,
          description:
            '整合包文件的绝对路径（.mrpack / .zip），或 Modrinth slug，如 fabulously-optimized',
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
        const layout = layoutFor(config, args.root, args.instance)
        assertInsideRoot(layout.gameDir, layout.root)
        const sources = sourcesFor(config)
        const dryRun = args.dryRun === true
        // slug 的下载也是写操作，必须等 runWrite 完成门禁并进入 job 后才开始。
        const op: Operation<DeployResult | RemoteDeployPlan> = {
          id: 'deploy',
          async *run(signal) {
            try {
              signal.throwIfAborted()
              const resolved = await resolvePackTarget({
                target: args.packPath,
                layout,
                source: sources.modrinth,
                mirrors: pickSources(config.china),
                signal,
                dryRun,
              })
              if (resolved.remote !== undefined && resolved.download !== undefined) {
                yield Op.result({
                  kind: 'remote-plan',
                  written: false,
                  instanceId: layout.instanceId,
                  gameDir: layout.gameDir,
                  pack: resolved.remote,
                  download: resolved.download,
                })
                return
              }
              const packPath = assertReadableTarget(resolved.path)
              const host = dryRun ? undefined : await hostFor({ ...config, root: layout.root })
              yield* createDeploy({
                packPath,
                layout,
                sources: pickSources(config.china),
                concurrency: config.concurrency,
                mirror: config.china,
                curseforge: sources.curseforge,
                overwriteOverrides: args.overwriteOverrides === true,
                dryRun,
                ...(config.java === undefined ? {} : { java: config.java }),
                ...(config.proxy === undefined ? {} : { proxy: config.proxy }),
                ...(args.allowHosts === undefined ? {} : { allowHosts: args.allowHosts }),
                ...(host === undefined ? {} : { host }),
              }).run(signal)
            } catch (error) {
              if (!isBlockPilotError(error)) throw error
              throw new BlockPilotToolError(error.code, error.message, error.hint, { cause: error })
            }
          },
        }
        return runWrite(ctx, config, {
          tool: 'blockpilot_deploy',
          kind: 'blockpilot-deploy',
          label: `deploy ${basename(args.packPath)} -> ${layout.instanceId}`,
          dryRun,
          exec,
          op,
        })
      },
    }),
  )
}
