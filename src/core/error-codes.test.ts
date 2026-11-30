import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { ERROR_CODES } from './error-codes.js'

const SRC = fileURLToPath(new URL('..', import.meta.url))
const DOC = fileURLToPath(new URL('../../docs/agents/error-codes.md', import.meta.url))

/** 源码里产生稳定码的三种写法：抛错、op 失败、边界兜底的默认参数。 */
const PATTERN = /(?:new BlockPilotError|Op\.failed)\(\s*'([A-Z0-9_]+)'|\bcode = '([A-Z0-9_]+)'/g

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...sourceFiles(path))
    } else if (path.endsWith('.ts') && !path.endsWith('.test.ts')) {
      out.push(path)
    }
  }
  return out
}

function codesInSource(): Map<string, string[]> {
  const found = new Map<string, string[]>()
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(PATTERN)) {
      const code = match[1] ?? match[2]
      if (code === undefined) continue
      const at = file.slice(SRC.length).replaceAll('\\', '/')
      found.set(code, [...(found.get(code) ?? []), at])
    }
  }
  return found
}

test('源码里的每个稳定码都登记在 ERROR_CODES', () => {
  const known = new Set<string>(ERROR_CODES)
  const unknown = [...codesInSource()]
    .filter(([code]) => !known.has(code))
    .map(([code, files]) => `${code}（${files[0]}）`)
  assert.deepEqual(
    unknown,
    [],
    `未登记的稳定码：${unknown.join('、')}。同步改 src/core/error-codes.ts 与 docs/agents/error-codes.md`,
  )
})

test('ERROR_CODES 没有死条目', () => {
  const used = new Set(codesInSource().keys())
  const dead = ERROR_CODES.filter((code) => !used.has(code))
  assert.deepEqual(dead, [], `注册表里这些码已无人使用：${dead.join('、')}`)
})

test('ERROR_CODES 有序且不重复', () => {
  assert.deepEqual([...ERROR_CODES], [...new Set(ERROR_CODES)].sort(), '注册表应按字母序、无重复')
})

test('每个稳定码都在错误码文档的表里', () => {
  const doc = readFileSync(DOC, 'utf8')
  const missing = ERROR_CODES.filter((code) => !doc.includes(`| \`${code}\` |`))
  assert.deepEqual(missing, [], `文档缺这些码的表格行：${missing.join('、')}`)
})
