/**
 * 工具清单守卫。
 *
 * README 的工具节、`src/tools/*.ts` 里的名字、`names.ts` 的注册表是同一份契约的
 * 三个副本。之前只有源码，改名时 README 会静默过期；商店与用户看的是 README 和
 * 包内工具，说法不一致就是缺陷。
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

import { READ_TOOLS, TOOL_NAMES, WRITE_TOOLS } from '../src/tools/names.js'

const toolsDir = new URL('../src/tools/', import.meta.url)
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')

function sourceNames(): string[] {
  const names = new Set<string>()
  for (const file of readdirSync(toolsDir)) {
    if (!file.endsWith('.ts') || file === 'names.ts') continue
    const text = readFileSync(new URL(file, toolsDir), 'utf8')
    for (const match of text.matchAll(/name: '(blockpilot_[a-z_]+)'/g)) {
      const name = match[1]
      if (name !== undefined) names.add(name)
    }
  }
  return [...names].sort()
}

function readmeLists(): { read: string[]; write: string[] } {
  const section = readme.split('## 工具')[1]?.split('\n## ')[0] ?? ''
  const lists: { read: string[]; write: string[] } = { read: [], write: [] }
  let mode: 'read' | 'write' | undefined
  for (const line of section.split('\n')) {
    if (line.startsWith('只读')) mode = 'read'
    else if (line.startsWith('写工具')) mode = 'write'
    const match = /^- `(blockpilot_[a-z_]+)`/.exec(line)
    if (match?.[1] !== undefined && mode !== undefined) lists[mode].push(match[1])
  }
  return { read: lists.read.sort(), write: lists.write.sort() }
}

test('注册表没有重复项', () => {
  assert.equal(new Set(TOOL_NAMES).size, TOOL_NAMES.length)
})

test('源码里的工具名与注册表一致', () => {
  assert.deepEqual(sourceNames(), [...TOOL_NAMES].sort())
})

test('README 的工具节列出全部工具，只读与写工具分组正确', () => {
  assert.deepEqual(readmeLists(), {
    read: [...READ_TOOLS].sort(),
    write: [...WRITE_TOOLS].sort(),
  })
})
