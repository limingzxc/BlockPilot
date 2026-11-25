import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanup, loadPlugin, makeInstance, tempRoot } from './helpers.js'

test('blockpilot_install dry-run returns a plan without writing', async () => {
  const root = tempRoot()
  try {
    const gameDir = makeInstance(root)
    const { tools, fiber } = await loadPlugin({ root, allowWrite: true })
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_install')
    assert.ok(tool)

    const value = await tool.execute(
      { packPath: gameDir, dryRun: true },
      { signal: new AbortController().signal },
    )
    const plan = value as {
      plan: { installs: unknown[]; manual: unknown[] }
      totalBytes: number
      heldBack: number
    }

    assert.ok(Array.isArray(plan.plan.installs))
    assert.ok(Array.isArray(plan.plan.manual))
    assert.equal(plan.totalBytes, 0)

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})
