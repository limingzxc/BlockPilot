import assert from 'node:assert/strict'
import { join } from 'node:path'
import test from 'node:test'
import { cleanup, loadPlugin, makeInstance, tempRoot } from './helpers.js'

test('plugin loads in a real Cordis context and registers the ten zero-risk tools', async () => {
  const root = tempRoot()
  try {
    makeInstance(root)
    const { tools, fiber } = await loadPlugin({ root })

    assert.deepEqual(
      tools.map((tool) => tool.name).sort(),
      [
        'blockpilot_accounts',
        'blockpilot_diagnose',
        'blockpilot_instances',
        'blockpilot_java',
        'blockpilot_launch',
        'blockpilot_logs',
        'blockpilot_mods',
        'blockpilot_preflight',
        'blockpilot_update_check',
        'blockpilot_verify',
      ].sort(),
    )

    const logs = tools.find((tool) => tool.name === 'blockpilot_logs')
    assert.ok(logs)
    const value = await logs.execute(
      { root, instance: 'default' },
      { signal: new AbortController().signal },
    )
    assert.equal((value as { dir: string }).dir, join(root, 'instances', 'default', 'logs'))

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})
