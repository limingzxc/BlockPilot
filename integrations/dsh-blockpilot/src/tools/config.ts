import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { InstanceConfig } from 'blockpilot'
import { configPath, readConfig, writeConfig } from 'blockpilot'
import { BlockPilotToolError } from '../adapter/errors.js'
import { assertInsideRoot } from '../adapter/guard.js'
import { asJson } from '../adapter/json.js'
import type { Config } from '../config.js'
import { layoutFor } from '../context.js'
import { renderConfigChange } from '../render/write-result.js'

const MIN_MEMORY = 512
const MAX_MEMORY = 65_536

/** 可删除的配置键。与 CLI 的 `--unset memory,java,jvmArgs` 同一套名字。 */
const UNSET_KEYS = ['memory', 'java', 'jvmArgs'] as const

/**
 * 查看或修改实例配置（内存 / Java / JVM 参数）。
 *
 * 不传任何修改参数时是纯读，不写盘；传了才写。写之前会先 `assertInsideRoot`，
 * 因为配置文件落在 `<实例>/.blockpilot/config.json`。
 */
export function registerConfig(ctx: Context, config: Config): void {
  ctx.tools.register(
    defineTool({
      name: 'blockpilot_config',
      description:
        '查看或修改实例配置：默认堆内存、固定 Java 路径、追加的 JVM 参数。\n' +
        '不传修改参数时只读；传了会写 <实例>/.blockpilot/config.json，需要审批。',
      parameters: {
        root: { type: 'string', description: '游戏根目录；缺省取配置' },
        instance: { type: 'string', description: '实例名；缺省取配置' },
        memoryMiB: { type: 'number', description: `最大堆内存（${MIN_MEMORY}–${MAX_MEMORY}）` },
        javaPath: { type: 'string', description: '这个实例固定使用的 java 路径' },
        jvmArgs: {
          type: 'array',
          items: { type: 'string' },
          description: '追加到 -Xmx 之后的 JVM 参数，整体替换',
        },
        unset: {
          type: 'array',
          items: { type: 'string', enum: [...UNSET_KEYS] },
          description: '删除配置项',
        },
        dryRun: { type: 'boolean', description: '只返回将要写入的配置，不写盘' },
      },
      output: {
        schema: { type: 'json' },
        render: (_args, value) => [{ type: 'text', text: renderConfigChange(value) }],
      },
      isConcurrencySafe: () => false,
      async execute(args) {
        const layout = layoutFor(config, args.root, args.instance)
        const before = readConfig(layout.gameDir)

        const unset = new Set<string>(args.unset ?? [])
        const changes =
          args.memoryMiB !== undefined ||
          args.javaPath !== undefined ||
          args.jvmArgs !== undefined ||
          unset.size > 0

        if (!changes) {
          return asJson({ path: configPath(layout.gameDir), config: before, written: false })
        }

        if (config.allowWrite !== true && args.dryRun !== true) {
          throw new BlockPilotToolError(
            'WRITE_DISABLED',
            'blockpilot_config 未启用',
            '把 allowWrite 设为 true',
          )
        }

        if (
          args.memoryMiB !== undefined &&
          (args.memoryMiB < MIN_MEMORY || args.memoryMiB > MAX_MEMORY)
        ) {
          throw new BlockPilotToolError(
            'BAD_MEMORY',
            `内存 ${args.memoryMiB} MB 超出范围`,
            `${MIN_MEMORY}–${MAX_MEMORY} MB`,
          )
        }

        const next: InstanceConfig = {
          version: 1,
          ...pickMemory(before, args.memoryMiB, unset.has('memory')),
          ...pickJava(before, args.javaPath, unset.has('java')),
          ...pickJvmArgs(before, args.jvmArgs, unset.has('jvmArgs')),
        }

        if (args.dryRun === true) {
          return asJson({
            path: configPath(layout.gameDir),
            before,
            config: next,
            written: false,
          })
        }

        assertInsideRoot(configPath(layout.gameDir), layout.root)
        const path = writeConfig(layout.gameDir, next)
        return asJson({ path, before, config: next, written: true })
      },
    }),
  )
}

function pickMemory(
  before: InstanceConfig,
  value: number | undefined,
  remove: boolean,
): { memoryMiB?: number } {
  if (remove) return {}
  const chosen = value ?? before.memoryMiB
  return chosen === undefined ? {} : { memoryMiB: chosen }
}

function pickJava(
  before: InstanceConfig,
  value: string | undefined,
  remove: boolean,
): { javaPath?: string } {
  if (remove) return {}
  const chosen = value ?? before.javaPath
  return chosen === undefined || chosen === '' ? {} : { javaPath: chosen }
}

function pickJvmArgs(
  before: InstanceConfig,
  value: readonly string[] | undefined,
  remove: boolean,
): { jvmArgs?: readonly string[] } {
  if (remove) return {}
  const chosen = value ?? before.jvmArgs
  return chosen === undefined || chosen.length === 0 ? {} : { jvmArgs: chosen }
}
