import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

test('write tools are not registered unless allowWrite is true', async () => {
  const root = tempRoot()
  try {
    const readOnly = await loadPlugin({ root })
    assert.equal(readOnly.tools.length, 10)
    assert.equal(
      readOnly.tools.some((tool) => tool.name === 'blockpilot_deploy'),
      false,
    )
    await readOnly.fiber.dispose()

    const writable = await loadPlugin({ root, allowWrite: true })
    assert.equal(writable.tools.length, 19)
    assert.ok(writable.tools.some((tool) => tool.name === 'blockpilot_deploy'))
    assert.ok(writable.tools.some((tool) => tool.name === 'blockpilot_install'))
    await writable.fiber.dispose()
  } finally {
    cleanup(root)
  }
})
