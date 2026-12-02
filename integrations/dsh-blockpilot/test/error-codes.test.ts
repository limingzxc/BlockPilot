import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { ERROR_CODES } from 'blockpilot'

/**
 * 适配层只允许两种码：core 的稳定码，或这里登记的适配层专用码。
 * core 的码表由 `error-codes.test.ts` 守着；这条测试防的是适配层自造新码。
 */
const ADAPTER_CODES = new Set([
  'AUTH_ACCOUNT_NOT_FOUND',
  'BAD_ARGS',
  'BAD_JAVA_MAJOR',
  'BAD_LOADER',
  'BAD_MEMORY',
  'BAD_TARGET',
  'NO_RESULT',
  'PATH_OUTSIDE_ROOT',
  'WRITE_DISABLED',
])
const PATTERN = /new BlockPilotToolError\(\s*'([A-Z0-9_]+)'/g
const SRC = fileURLToPath(new URL('../src', import.meta.url))

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(path))
    else if (path.endsWith('.ts') && !path.endsWith('.test.ts')) out.push(path)
  }
  return out
}

test('适配层抛出的码都在 core 注册表或适配层清单里', () => {
  const known = new Set<string>([...ERROR_CODES, ...ADAPTER_CODES])
  const unknown: string[] = []
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(PATTERN)) {
      const code = match[1]
      if (code !== undefined && !known.has(code)) {
        unknown.push(`${code}（${file.slice(SRC.length).replaceAll('\\', '/')}）`)
      }
    }
  }
  assert.deepEqual(unknown, [], `未登记的适配层码：${unknown.join('、')}`)
})
