/**
 * MCP 兼容路径 smoke：用标准 MCP 客户端接 `dist/mcp/server.js`。
 *
 * 这条路径不依赖 DSH：任何 MCP 客户端都能发现 `preflight_modpack` /
 * `diagnose_crash`。它同时是 DSH `@deepseek-ai/dsh-mcp-client` 的兜底验证。
 *
 * 用法：`npm run build && node scripts/dsh-mcp-probe.mjs`
 */
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const server = join(root, 'dist', 'mcp', 'server.js')

if (!existsSync(server)) {
  console.error(`[mcp-probe] 找不到 ${server}；先 npm run build`)
  process.exit(1)
}

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [server],
  cwd: root,
  stderr: 'pipe',
})

const client = new Client({ name: 'blockpilot-mcp-probe', version: '0.0.0' }, { capabilities: {} })
await client.connect(transport)

const listed = await client.listTools()
const names = listed.tools.map((tool) => tool.name)
console.log(`[mcp-probe] tools: ${names.join(', ')}`)

for (const required of ['preflight_modpack', 'diagnose_crash']) {
  if (!names.includes(required)) {
    console.error(`[mcp-probe] 缺少工具 ${required}`)
    process.exitCode = 1
  }
}

const instance = join(root, 'fixtures', 'instance-ok')
if (existsSync(instance)) {
  const result = await client.callTool({
    name: 'preflight_modpack',
    arguments: { path: instance },
  })
  console.log(`[mcp-probe] preflight isError=${result.isError === true}`)
  console.log(`[mcp-probe] preflight ${String(result.content?.[0]?.text ?? '').split('\n')[0]}`)
} else {
  console.log('[mcp-probe] fixtures/instance-ok 不存在，跳过 preflight 调用')
}

const logsDir = join(root, 'fixtures', 'mcroot', 'instances', 'fo', 'logs')
const log = existsSync(logsDir)
  ? readdirSync(logsDir).find((name) => name.endsWith('.log'))
  : undefined
if (log !== undefined) {
  const result = await client.callTool({
    name: 'diagnose_crash',
    arguments: { logPath: join(logsDir, log) },
  })
  console.log(`[mcp-probe] diagnose isError=${result.isError === true}`)
  console.log(`[mcp-probe] diagnose ${String(result.content?.[0]?.text ?? '').split('\n')[0]}`)
} else {
  console.log('[mcp-probe] 没有 fixture 日志，跳过 diagnose 调用')
}

await client.close()
