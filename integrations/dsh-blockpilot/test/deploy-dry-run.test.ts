import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

const PACK = fileURLToPath(new URL('../../../fixtures/demo.mrpack', import.meta.url))

test('blockpilot_deploy dry-run returns a plan without writing', {
  skip: !existsSync(PACK),
}, async () => {
  const root = tempRoot()
  try {
    const { tools, fiber } = await loadPlugin({ root, allowWrite: true })
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_deploy')
    assert.ok(tool)

    const value = await tool.execute(
      { packPath: PACK, root, instance: 'test', dryRun: true },
      { signal: new AbortController().signal },
    )
    const result = value as {
      plan?: { packName: string; files: number; mods: number; downloads: unknown[] }
    }

    assert.ok(result.plan)
    assert.equal(result.plan.packName, 'BlockPilot Fixture Pack')
    assert.equal(result.plan.files, 3)
    assert.equal(result.plan.mods, 3)
    assert.equal(result.plan.downloads.length, 2)
    assert.equal(existsSync(join(root, 'instances', 'test')), false)

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})
