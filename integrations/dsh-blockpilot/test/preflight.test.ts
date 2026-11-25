import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanup, loadPlugin, makeInstance, tempRoot } from './helpers.js'

test('blockpilot_preflight returns a report for an instance directory', async () => {
  const root = tempRoot()
  try {
    const gameDir = makeInstance(root)
    const { tools, fiber } = await loadPlugin({ root })
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_preflight')
    assert.ok(tool)

    const value = await tool.execute({ path: gameDir }, { signal: new AbortController().signal })
    const report = value as {
      verdict: string
      stats: { mods: number }
      findings: unknown[]
    }

    assert.equal(typeof report.verdict, 'string')
    assert.equal(typeof report.stats.mods, 'number')
    assert.ok(Array.isArray(report.findings))

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})
