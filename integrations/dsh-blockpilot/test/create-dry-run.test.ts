import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

test('create dry-run 不联网、不创建实例，已有实例不被修改', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('dry-run must not install')
  })
  const root = tempRoot()
  const { tools, fiber } = await loadPlugin({ root, allowWrite: true, background: false })
  try {
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_create')
    assert.ok(tool)
    const args = { gameVersion: '1.20.1', instance: 'new', loader: 'fabric', dryRun: true }
    const value = await tool.execute(args, { signal: new AbortController().signal })
    assert.equal((value as { written: boolean }).written, false)
    assert.equal(existsSync(join(root, 'instances')), false)
    const marker = join(root, 'instances', 'existing', 'mmc-pack.json')
    mkdirSync(join(root, 'instances', 'existing'), { recursive: true })
    writeFileSync(marker, 'original identity')
    await tool.execute({ ...args, instance: 'existing' }, { signal: new AbortController().signal })
    assert.equal(readFileSync(marker, 'utf8'), 'original identity')
    assert.equal(existsSync(join(root, 'versions')), false)
    assert.equal(requests.mock.callCount(), 0)
  } finally {
    await fiber.dispose()
    cleanup(root)
  }
})
