import assert from 'node:assert/strict'
import { join } from 'node:path'
import test from 'node:test'
import { BlockPilotToolError } from '../src/adapter/errors.js'
import { cleanup, loadPlugin, makeInstance, tempRoot, writeLog } from './helpers.js'

const CRASH = [
  '[12:00:00] [main/ERROR]: Uncaught exception in thread "main"',
  'java.lang.RuntimeException: boom',
  '\tat com.example.Example.tick(Example.java:42) ~[example.jar:?]',
  '\tat net.minecraft.client.main.Main.main(Main.java:1) ~[client.jar:?]',
].join('\n')

test('blockpilot_diagnose parses a log and rejects non-log inputs', async () => {
  const root = tempRoot()
  try {
    const gameDir = makeInstance(root)
    const logPath = writeLog(join(gameDir, 'logs'), 'latest.log', CRASH)
    const badPath = writeLog(join(gameDir, 'logs'), 'notes.md', 'not a log')

    const { tools, fiber } = await loadPlugin({ root })
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_diagnose')
    assert.ok(tool)

    const value = await tool.execute({ logPath }, { signal: new AbortController().signal })
    const result = value as { verdict: string; lineCount: number }
    assert.equal(typeof result.verdict, 'string')
    assert.ok(result.lineCount > 0)

    await assert.rejects(
      () => tool.execute({ logPath: badPath }, { signal: new AbortController().signal }),
      (error: unknown) => error instanceof BlockPilotToolError && error.code === 'BAD_LOG',
    )

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})
