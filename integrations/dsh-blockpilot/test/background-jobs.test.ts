import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { completedOutcome, outcomeFromError } from '../src/adapter/jobs.js'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

const PACK = fileURLToPath(new URL('../../../fixtures/demo.mrpack', import.meta.url))

interface StartedJob {
  kind: string
  label: string
  owner?: string
  run(job: unknown): unknown
}

test('deploy hands the session id to the jobs service, not the agent object', {
  skip: !existsSync(PACK),
}, async () => {
  const root = tempRoot()
  try {
    const started: StartedJob[] = []
    const jobs = {
      start(spec: StartedJob) {
        started.push(spec)
        return 'job-test-1'
      },
    }
    const { tools, fiber } = await loadPlugin({ root, allowWrite: true }, { jobs })
    const tool = tools.find((candidate) => candidate.name === 'blockpilot_deploy')
    assert.ok(tool)

    const value = await tool.execute(
      { packPath: PACK, root, instance: 'background' },
      { signal: new AbortController().signal, agent: { id: 'session-test-1' } },
    )

    assert.deepEqual(value, { kind: 'background', jobId: 'job-test-1' })
    assert.equal(started.length, 1)
    assert.equal(started[0]?.kind, 'blockpilot-deploy')
    assert.equal(started[0]?.owner, 'session-test-1')
    assert.equal(existsSync(join(root, 'instances', 'background')), false)

    await fiber.dispose()
  } finally {
    cleanup(root)
  }
})

test('job outcomes keep the DSH JobOutcome shape', () => {
  assert.deepEqual(completedOutcome({ ok: true }), { status: 'completed', result: '{"ok":true}' })
  assert.deepEqual(outcomeFromError(new Error('boom')), { status: 'failed', detail: 'boom' })

  const aborted = new Error('aborted')
  aborted.name = 'AbortError'
  assert.deepEqual(outcomeFromError(aborted), { status: 'killed', detail: 'cancelled' })
})
