import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { collect } from '../events/operation.js'
import { resolveLayout } from '../layout.js'
import { createInstance } from './index.js'

function withTemp(fn: (root: string) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'bp-create-'))
  return fn(root).finally(() => rmSync(root, { recursive: true, force: true }))
}

test('Forge 没给 java：在下载原版之前就报 NEED_JAVA', async () => {
  await withTemp(async (root) => {
    const layout = resolveLayout(root, 'fo')
    await assert.rejects(
      () =>
        collect(
          createInstance({
            layout,
            gameVersion: '1.20.1',
            loader: { kind: 'forge', version: 'latest' },
          }),
        ),
      (err: unknown) =>
        err instanceof Error && (err as Error & { code?: string }).code === 'NEED_JAVA',
    )
  })
})
