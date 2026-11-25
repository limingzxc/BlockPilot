import assert from 'node:assert/strict'
import test from 'node:test'
import { BlockPilotToolError } from '../src/adapter/errors.js'
import { cleanup, loadPlugin, makeInstance, tempRoot } from './helpers.js'

test('verify and update_check fail with LOCK_NOT_FOUND on an unmanaged instance', async () => {
  const root = tempRoot()
  try {
    makeInstance(root)
    const { tools, fiber } = await loadPlugin({ root })

    for (const name of ['blockpilot_verify', 'blockpilot_update_check']) {
      const tool = tools.find((candidate) => candidate.name === name)
      assert.ok(tool)
      await assert.rejects(
        () => tool.execute({ root }, { signal: new AbortController().signal }),
        (error: unknown) => error instanceof BlockPilotToolError && error.code === 'LOCK_NOT_FOUND',
      )
    }

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})
