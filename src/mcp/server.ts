/**
 * MCP server —— 第二个 Consumer。
 *
 * 规矩：stdout 被协议独占，任何调试输出都必须走 stderr。
 * 这里不实现任何业务逻辑，只把 core 的 OpEvent 翻译成 MCP 的进度通知与工具返回。
 */

import { existsSync } from 'node:fs'
import { delimiter, dirname, join, resolve } from 'node:path'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  type CallToolResult,
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js'
import { createContentSources } from '../assembly.js'
import type { DiagResult } from '../core/diagnostics/index.js'
import { createDiagnose } from '../core/diagnostics/index.js'
import {
  assertInsideAllowedRoots,
  assertLogFile,
  assertModsDir,
} from '../core/diagnostics/input.js'
import { errMessage, isBlockPilotError } from '../core/errors.js'
import { consumeEvents } from '../core/events/consume.js'
import { detectHost } from '../core/host/index.js'
import type { InstanceSummary } from '../core/instance/list.js'
import { listInstances } from '../core/instance/list.js'
import { defaultRoot } from '../core/layout.js'
import { createPreflight } from '../core/preflight/index.js'
import type { PreflightReport } from '../core/preflight/types.js'
import { applyProxy } from '../core/proxy.js'
import { VERSION } from '../core/version-info.js'

const PREFLIGHT_TOOL = 'preflight_modpack'
const DIAG_TOOL = 'diagnose_crash'
const LIST_TOOL = 'list_instances'

/**
 * 允许读取的根目录，来自启动 MCP 的客户端环境。
 *
 * 用系统路径分隔符（Windows `;`，其它 `:`）——和 PATH 一样，避免「盘符本身
 * 带冒号」这种解析歧义。不设时只保留扩展名与大小限制。
 */
function allowedReadRoots(): readonly string[] {
  const raw = process.env.BLOCKPILOT_ALLOWED_ROOTS
  if (raw === undefined || raw.trim() === '') return []
  return raw
    .split(delimiter)
    .map((s) => s.trim())
    .filter((s) => s !== '')
}

/** 输入守卫的失败：稳定机器码 + 人话 + 建议，与 Op.failed 的呈现一致。 */
function inputError(err: unknown): CallToolResult | null {
  if (!isBlockPilotError(err)) return null
  const hint = err.hint === undefined ? '' : `\n${err.hint}`
  const config =
    err.code === 'PATH_OUTSIDE_ALLOWED_ROOTS'
      ? '\n可用 BLOCKPILOT_ALLOWED_ROOTS 配置允许目录（多个用系统路径分隔符隔开）'
      : ''
  return {
    content: [{ type: 'text', text: `${err.code}: ${err.message}${hint}${config}` }],
    isError: true,
  }
}

// 环境变量里有代理就应用。失败不退出——没有代理 MCP 仍然可用
try {
  const applied = applyProxy()
  if (applied !== undefined) process.stderr.write(`[blockpilot] proxy ${applied}\n`)
} catch (err) {
  process.stderr.write(`[blockpilot] proxy ignored: ${String(err)}\n`)
}

const tools: Tool[] = [
  {
    name: PREFLIGHT_TOOL,
    title: '预检整合包',
    annotations: { readOnlyHint: true, openWorldHint: true },
    description: [
      '检查一个 Minecraft 整合包或实例能否运行。不下载、不启动游戏、不登录账户。',
      '',
      '支持两种输入：',
      '- `.mrpack` 文件：会联网查 Modrinth 元数据，做递归依赖闭包，并给出可执行的修复计划',
      '- 实例目录：MultiMC/Prism 实例、裸 .minecraft、任何带 mods/ 的目录。离线读 jar 内的',
      '  fabric.mod.json / mods.toml，只能判断「缺哪个 modId」，给不出下载地址',
      '',
      '适用场景：用户拿来一个整合包想知道能不能装；或者装完还没启动，想知道会不会崩。',
      '',
      '返回 verdict 四选一：',
      '- ok：检查通过',
      '- warn：能跑但有风险（如仅服务端模组装在客户端）',
      '- blocked：跑不了，findings 里有 blocker 级问题',
      '- unknown：有模组查不到元数据，结论不可靠',
      '',
      '重要：unknown 不等于 ok。看到 unknown 时，必须告诉用户"有 N 个模组没能校验"，',
      '不要说"没问题"。findings 里每条都带 code（稳定机器码）、message（人话）、hint（建议动作），',
      '直接引用 hint，不要自己发明修复方案。',
      '',
      '确认要装时不要自己写脚本下载 jar：给出 `blockpilot deploy <包> --root <root>` 让用户执行。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            '整合包文件路径，支持 .mrpack。**优先传绝对路径**——server 的工作目录由启动它的客户端决定，相对路径容易解析到意外位置。',
        },
        includeHost: {
          type: 'boolean',
          description:
            '可选。stdio 模式下 MCP 就跑在用户本机，传 true 会额外检测本机 Java 与内存并给出 Java 结论（多花 1–3 秒）。',
        },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: DIAG_TOOL,
    title: '分析崩溃日志',
    annotations: { readOnlyHint: true, openWorldHint: false },
    description: [
      '读一份 Minecraft 崩溃日志，判断崩溃原因，并尽量指认到具体模组。只读文件，不改任何东西。',
      '',
      '返回两样东西：',
      '- primary：按规则匹配到的最可能根因（kind / 行号 / 人话解释 / 建议动作）',
      '- culprits：按证据强度排序的嫌疑模组，带判定依据（如「栈帧标明了来源 foo.jar」',
      '  「日志里点名了 foo.mixins.json」「包名属于它」）',
      '',
      '适用场景：用户贴了一份日志或问"为什么崩了"。优先用这个工具，不要靠肉眼读日志。',
      '',
      '重要约束：',
      '- culprits 为空时必须明确说"日志里定位不到具体模组"，绝对不要凭印象猜一个名字。',
      '  猜错会让用户去删一个无辜的模组，问题依旧而且多了一个新问题。',
      '- 多个 culprit 时，先说第一个，并说明依据；后面的只作为"也可能相关"。',
      '- 直接引用 hint，不要自己发明修复方案。',
      '- verdict=clean 表示日志里没有异常，不等于游戏没崩——可能是被外部杀掉或日志没写完。',
      '- 只接受 .log / .txt，单份上限 20 MB；设了 BLOCKPILOT_ALLOWED_ROOTS 时路径必须在其下。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        logPath: {
          type: 'string',
          description:
            '日志文件路径，通常是 `<实例>/logs/latest.log`、带时间戳的会话日志、hs_err_pid*.log 或 crash-reports/*.txt。**优先传绝对路径**；只接受 .log / .txt，且不超过 20 MB，避免变成任意文件读取。',
        },
        modsDir: {
          type: 'string',
          description:
            '可选。实例的 mods 目录，用于把栈帧归到具体模组。不传时按 `<日志目录>/../mods` 推断。',
        },
      },
      required: ['logPath'],
      additionalProperties: false,
    },
  },
  {
    name: LIST_TOOL,
    title: '列出实例',
    annotations: { readOnlyHint: true, openWorldHint: false },
    description: [
      '列出游戏根目录 `<root>/instances/` 下的全部实例：实例名、MC 版本与加载器、',
      '启用的模组数、上次部署是否完整。只读、离线，不读 jar、不联网。',
      '',
      '适用场景：用户问"我有哪些实例"、"这个实例是什么版本"，或需要在多个实例之间挑一个。',
      '',
      '`lock` 字段的含义：',
      '- complete：上次部署走完且没有失败项',
      '- incomplete：上次部署没走完，verify 会报不完整',
      '- corrupt：lock.json 坏了，需要重跑一次 deploy',
      '- null：没有 lock，不是 deploy 装出来的（手工搭的实例）',
      '',
      '本服务只有只读工具。用户要装包、启停模组、新建实例时，**不要自己写脚本下载 jar',
      '或拼 java 命令**——给出对应的 `blockpilot` 命令让用户在终端执行，例如',
      '`blockpilot deploy <包> --root <root> --instance <名字>`。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        root: {
          type: 'string',
          description: '游戏根目录；缺省用 BlockPilot 的默认数据目录。只读 `<root>/instances/`。',
        },
      },
      additionalProperties: false,
    },
  },
]

/** 把报告压成一段 AI 能直接读的文本。不追求好看，追求信息密度。 */
function renderForModel(report: PreflightReport): string {
  const head = `verdict=${report.verdict} mods=${report.stats.mods} resolved=${report.stats.resolved} unresolved=${report.stats.unresolved}`
  if (report.findings.length === 0) return `${head}\n无问题。`
  const body = report.findings
    .map((f) => {
      const parts = [`[${f.severity}] ${f.code}: ${f.message}`]
      if (f.hint !== undefined) parts.push(`  hint: ${f.hint}`)
      if (f.subject !== undefined) parts.push(`  subject: ${f.subject}`)
      return parts.join('\n')
    })
    .join('\n')
  return `${head}\n${body}`
}

/** 崩溃分析的模型侧呈现。同样追求信息密度，而不是好看。 */
function renderDiagForModel(r: DiagResult): string {
  const head = `verdict=${r.verdict} lines=${r.lineCount} frames=${r.frameCount}`
  const lines: string[] = [head]

  if (r.primary !== null) {
    lines.push(`primary: ${r.primary.kind} @line ${r.primary.line}`)
    lines.push(`  message: ${r.primary.message}`)
    lines.push(`  hint: ${r.primary.hint}`)
  } else {
    lines.push('primary: 无')
  }

  if (r.culprits.length === 0) {
    lines.push('culprits: 无')
    for (const n of r.attributionNotes) lines.push(`  note: ${n}`)
  } else {
    lines.push('culprits（按证据强度排序）:')
    for (const c of r.culprits.slice(0, 5)) {
      const who = c.name === undefined ? c.modId : `${c.name} / ${c.modId}`
      lines.push(
        `  - ${who} ${c.version ?? ''} file=${c.fileName} frames=${c.frames} score=${c.score}`,
      )
      lines.push(`    reasons: ${c.reasons.join(' | ')}`)
      lines.push(`    frame: ${c.sampleFrame}`)
    }
  }

  const others = r.signals.filter((s) => s !== r.primary)
  if (others.length > 0) {
    lines.push('其他线索（可能是连锁反应）:')
    for (const s of others) lines.push(`  - ${s.kind} @line ${s.line}: ${s.hint}`)
  }

  return lines.join('\n')
}

/** 实例列表的模型侧呈现：一行一个，字段名与 JSON 一致，方便模型引用。 */
function renderInstancesForModel(root: string, list: readonly InstanceSummary[]): string {
  const head = `root=${root} instances=${list.length}`
  if (list.length === 0) return `${head}\n没有实例。`
  const lines = [head]
  for (const i of list) {
    const loader =
      i.loader.kind === 'vanilla'
        ? `${i.gameVersion} vanilla`
        : `${i.gameVersion} ${i.loader.kind} ${i.loader.version}`
    const lock = i.lock === null ? 'null' : i.lock
    lines.push(
      `  - ${i.id} ${loader} mods=${i.enabledMods} disabled=${i.disabledMods} lock=${lock}`,
    )
  }
  return lines.join('\n')
}

const server = new Server({ name: 'blockpilot', version: VERSION }, { capabilities: { tools: {} } })

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }))

server.setRequestHandler(CallToolRequestSchema, async (request, extra): Promise<CallToolResult> => {
  if (request.params.name === LIST_TOOL) {
    const rawRoot = request.params.arguments?.root
    let root: string
    try {
      root =
        typeof rawRoot === 'string' && rawRoot.length > 0
          ? assertInsideAllowedRoots(rawRoot, allowedReadRoots())
          : defaultRoot()
    } catch (err) {
      const failure = inputError(err)
      if (failure !== null) return failure
      return {
        content: [{ type: 'text', text: `list_instances input failed: ${errMessage(err)}` }],
        isError: true,
      }
    }

    const instances = listInstances(root)
    return {
      content: [{ type: 'text', text: renderInstancesForModel(root, instances) }],
      structuredContent: { root, instances } as unknown as Record<string, unknown>,
    }
  }

  if (request.params.name === DIAG_TOOL) {
    const rawLog = request.params.arguments?.logPath
    if (typeof rawLog !== 'string' || rawLog.length === 0) {
      return {
        content: [{ type: 'text', text: 'missing required argument: logPath' }],
        isError: true,
      }
    }

    // 只读诊断输入，不是任意文件读取器：扩展名、大小、允许目录三条边界
    // 收在 core 的同一个守卫里（ADR-0001 要求边界写进协议，工具描述里有摘要）
    const roots = allowedReadRoots()
    let logPath: string
    let modsDir: string
    try {
      logPath = assertLogFile(rawLog, { allowedRoots: roots })

      // 日志默认在 `<实例>/logs/xxx.log`，所以 mods 目录是 `../mods`。
      // 显式传的就校验；推断出来的只在存在时校验（不存在时 diag 用空索引）
      const rawModsDir = request.params.arguments?.modsDir
      if (typeof rawModsDir === 'string' && rawModsDir.length > 0) {
        modsDir = assertModsDir(rawModsDir, { allowedRoots: roots })
      } else {
        const inferred = join(dirname(dirname(logPath)), 'mods')
        modsDir = existsSync(inferred) ? assertModsDir(inferred, { allowedRoots: roots }) : inferred
      }
    } catch (err) {
      const failure = inputError(err)
      if (failure === null) {
        return {
          content: [{ type: 'text', text: `diagnose input failed: ${errMessage(err)}` }],
          isError: true,
        }
      }
      return failure
    }

    const progressToken = request.params._meta?.progressToken
    const op = createDiagnose({ logPath, modsDir })

    try {
      return await consumeEvents<DiagResult, CallToolResult>(op.run(extra.signal), {
        onProgress: async (ev) => {
          if (progressToken !== undefined) {
            await extra.sendNotification({
              method: 'notifications/progress',
              params: { progressToken, progress: ev.done, total: ev.total, message: ev.label },
            })
          }
        },
        onLog: (ev) => {
          process.stderr.write(`[blockpilot] ${ev.code}\n`)
        },
        onResult: (r) => ({
          content: [{ type: 'text', text: renderDiagForModel(r) }],
          structuredContent: r as unknown as Record<string, unknown>,
        }),
        onFailed: (ev) => ({
          content: [{ type: 'text', text: `${ev.code}: ${ev.message}` }],
          isError: true,
        }),
        onEnd: () => ({
          content: [{ type: 'text', text: 'diag finished without a result' }],
          isError: true,
        }),
      })
    } catch (err) {
      return { content: [{ type: 'text', text: `diag crashed: ${String(err)}` }], isError: true }
    }
  }

  if (request.params.name !== PREFLIGHT_TOOL) {
    return {
      content: [{ type: 'text', text: `unknown tool: ${request.params.name}` }],
      isError: true,
    }
  }

  const rawPath = request.params.arguments?.path
  if (typeof rawPath !== 'string' || rawPath.length === 0) {
    return {
      content: [{ type: 'text', text: 'missing required argument: path' }],
      isError: true,
    }
  }

  const target = resolve(rawPath)
  if (!existsSync(target)) {
    return {
      content: [{ type: 'text', text: `target not found: ${target}` }],
      isError: true,
    }
  }

  const progressToken = request.params._meta?.progressToken
  // stdio 的 MCP 进程就在用户本机上，可以选择性给出「本机 Java 够不够」的结论。
  // 缺省不检测：detectHost 要起若干次 JVM，只读查询不该默认付这个代价。
  const includeHost = request.params.arguments?.includeHost === true
  const host = includeHost ? await detectHost() : undefined
  const content = createContentSources()
  const op = createPreflight({
    target,
    source: content.modrinth,
    ...(host === undefined ? {} : { host }),
    curseforge: content.curseforge,
  })

  try {
    return await consumeEvents<PreflightReport, CallToolResult>(op.run(extra.signal), {
      onProgress: async (ev) => {
        if (progressToken !== undefined) {
          await extra.sendNotification({
            method: 'notifications/progress',
            params: { progressToken, progress: ev.done, total: ev.total, message: ev.label },
          })
        }
      },
      // stdout 不能碰，日志一律 stderr
      onLog: (ev) => {
        process.stderr.write(`[blockpilot] ${ev.code}\n`)
      },
      onResult: (report) => ({
        content: [{ type: 'text', text: renderForModel(report) }],
        structuredContent: report as unknown as Record<string, unknown>,
      }),
      onFailed: (ev) => ({
        content: [{ type: 'text', text: `${ev.code}: ${ev.message}` }],
        isError: true,
      }),
      onEnd: () => ({
        content: [{ type: 'text', text: 'preflight finished without a result' }],
        isError: true,
      }),
    })
  } catch (err) {
    return {
      content: [{ type: 'text', text: `preflight crashed: ${String(err)}` }],
      isError: true,
    }
  }
})

const transport = new StdioServerTransport()
await server.connect(transport)
process.stderr.write('[blockpilot] mcp server ready on stdio\n')
