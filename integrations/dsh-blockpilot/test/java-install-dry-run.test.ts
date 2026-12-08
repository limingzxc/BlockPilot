import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

test('java_install dry-run 只返回计划，不联网或创建 Java 目录', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('dry-run must not install')
  })
  const root = tempRoot()
  const { tools, fiber } = await loadPlugin({ root, allowWrite: true, background: false })
  try {
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_java_install')
    assert.ok(tool)
    const value = await tool.execute(
      { major: 21, dryRun: true },
      {
        signal: new AbortController().signal,
      },
    )
    assert.equal((value as { written: boolean }).written, false)
    assert.equal(existsSync(join(root, 'java')), false)
    assert.equal(requests.mock.callCount(), 0)
  } finally {
    await fiber.dispose()
    cleanup(root)
  }
})
