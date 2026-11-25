import assert from 'node:assert/strict'
import test from 'node:test'
import type { OpEvent, Operation } from 'blockpilot'
import { Op } from 'blockpilot'
import { BlockPilotToolError } from '../src/adapter/errors.js'
import { collectOperation } from '../src/adapter/operation.js'

function fakeOperation<T>(events: readonly OpEvent<T>[]): Operation<T> {
  return {
    id: 'fake',
    run: async function* () {
      for (const event of events) yield event
    },
  }
}

test('collectOperation maps failed events to BlockPilotToolError', async () => {
  const op = fakeOperation([Op.failed('NETWORK_ERROR', '网络失败', '检查代理')])

  await assert.rejects(
    () => collectOperation(op, new AbortController().signal),
    (error: unknown) =>
      error instanceof BlockPilotToolError &&
      error.code === 'NETWORK_ERROR' &&
      error.hint === '检查代理',
  )
})

test('collectOperation throws NO_RESULT when the stream ends without a result', async () => {
  const op = fakeOperation([Op.done()])

  await assert.rejects(
    () => collectOperation(op, new AbortController().signal),
    (error: unknown) => error instanceof BlockPilotToolError && error.code === 'NO_RESULT',
  )
})

test('collectOperation preserves AbortError', async () => {
  const op = fakeOperation([])
  const controller = new AbortController()
  controller.abort()

  await assert.rejects(
    () => collectOperation(op, controller.signal),
    (error: unknown) => error instanceof Error && error.name === 'AbortError',
  )
})
