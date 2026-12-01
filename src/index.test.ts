/**
 * 库入口的烟测。
 *
 * 这个文件不测业务，只保证 `package.json` 的 `exports` 指向的入口真的能 import，
 * 且关键符号没有在重构中被改名/删掉。
 *
 * 第二个用例守的是另一件事：`scripts/entry-smoke.mjs` 的 `REQUIRED` 是手工清单，
 * 只做「列了的还在吗」，做不了「用到的列了吗」。0.4.0 给插件补 20 个导出时，
 * 清单一个都没动而 CI 全绿——缺口就在这里补上。
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { BlockPilotError, createVerify, Op, resolveLayout } from './index.js'

test('库入口导出 Operation 原语与布局', () => {
  const layout = resolveLayout('/tmp/blockpilot-entry', 'x')
  assert.equal(layout.instanceId, 'x')
  assert.equal(typeof Op.log, 'function')
  assert.equal(typeof createVerify, 'function')
  assert.equal(new BlockPilotError('X', 'boom').code, 'X')
})

const SMOKE = fileURLToPath(new URL('../scripts/entry-smoke.mjs', import.meta.url))
const PLUGIN_SRC = fileURLToPath(new URL('../integrations/dsh-blockpilot/src', import.meta.url))

/** `REQUIRED` 的键：每行形如 `  name: 'function',`，注释行与嵌套对象不参与。 */
function smokeRequired(): Set<string> {
  const text = readFileSync(SMOKE, 'utf8')
  const block = /const REQUIRED = \{([\s\S]*?)\n\}/.exec(text)?.[1] ?? ''
  const names = new Set<string>()
  for (const line of block.split('\n')) {
    const match = /^\s{2}([A-Za-z_$][\w$]*)\s*:/.exec(line)
    if (match?.[1] !== undefined) names.add(match[1])
  }
  return names
}

function pluginFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...pluginFiles(path))
    else if (path.endsWith('.ts') && !path.endsWith('.test.ts')) out.push(path)
  }
  return out
}

/**
 * 插件从 `blockpilot` 根导出的**值** import。
 *
 * `import type` 整句先剔掉（类型不进运行时，entry-smoke 也验不了），
 * 再取 `import { … } from 'blockpilot'` 里的标识符；`X as Y` 取原名 X。
 */
function pluginValueImports(): Set<string> {
  const names = new Set<string>()
  for (const file of pluginFiles(PLUGIN_SRC)) {
    const text = readFileSync(file, 'utf8').replace(
      /import\s+type\s*\{[^}]*\}\s*from\s*'blockpilot'/g,
      '',
    )
    for (const match of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'blockpilot'/g)) {
      for (const raw of (match[1] ?? '').split(',')) {
        const piece = raw.trim()
        if (piece === '' || piece.startsWith('type ')) continue
        const [original] = piece.split(/\s+as\s+/)
        if (original !== undefined && original !== '') names.add(original.trim())
      }
    }
  }
  return names
}

test('插件值 import 的每个符号都在 entry-smoke 的必需清单里', () => {
  const required = smokeRequired()
  assert.ok(required.size > 0, '没能从 entry-smoke.mjs 解析出 REQUIRED')

  const used = pluginValueImports()
  assert.ok(used.size > 0, '没能从插件源码解析出任何 import')

  const missing = [...used].filter((name) => !required.has(name)).sort()
  assert.deepEqual(
    missing,
    [],
    `这些符号插件在用，但 entry-smoke 没验：${missing.join('、')}。` +
      '同步改 scripts/entry-smoke.mjs 的 REQUIRED',
  )
})
