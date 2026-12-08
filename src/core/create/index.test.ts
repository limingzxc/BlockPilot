import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'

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

function mockInstall(t: TestContext, failure?: 'vanilla' | 'loader'): void {
  const bytes = Buffer.from('verified test jar')
  const sha1 = createHash('sha1').update(bytes).digest('hex')
  const artifact = (name: string) => ({
    path: `test/${name}.jar`,
    url: `https://libraries.minecraft.net/test/${name}.jar`,
    sha1,
    size: bytes.length,
  })
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = String(input)
    if (url.endsWith('version_manifest_v2.json')) {
      return Response.json({
        versions: [{ id: '1.20.1', url: 'https://piston-meta.mojang.com/test-version.json' }],
      })
    }
    if (url.endsWith('test-version.json')) {
      return Response.json({
        id: '1.20.1',
        type: 'release',
        assets: '5',
        mainClass: 'net.minecraft.client.main.Main',
        libraries: [],
        downloads: { client: artifact('vanilla') },
      })
    }
    if (url.endsWith('/profile/json')) {
      return Response.json({
        id: 'fabric-loader-0.16.7-1.20.1',
        inheritsFrom: '1.20.1',
        mainClass: 'net.fabricmc.loader.impl.launch.knot.KnotClient',
        libraries: [{ name: 'test:loader:1', downloads: { artifact: artifact('loader') } }],
      })
    }
    if (url.endsWith('/versions/loader/1.20.1')) {
      return Response.json([{ loader: { version: '0.16.7', stable: true } }])
    }
    if (url.endsWith(`/test/${failure}.jar`)) return new Response(null, { status: 503 })
    if (url.endsWith('/test/vanilla.jar') || url.endsWith('/test/loader.jar')) {
      return new Response(bytes)
    }
    throw new Error(`Unexpected request: ${url}`)
  })
}

for (const failure of ['vanilla', 'loader'] as const) {
  test(`${failure} 下载失败时创建实例失败，不返回可启动版本`, async (t) => {
    mockInstall(t, failure)
    await withTemp(async (root) => {
      const layout = resolveLayout(root, 'test')
      await assert.rejects(
        () =>
          collect(
            createInstance({
              layout,
              gameVersion: '1.20.1',
              loader: { kind: 'fabric', version: '0.16.7' },
            }),
          ),
        { code: failure === 'vanilla' ? 'VANILLA_FAILED' : 'LOADER_FAILED' },
      )
      assert.equal(existsSync(layout.mods), false)
    })
  })
}

test('原版和加载器均下载成功后返回实际版本', async (t) => {
  mockInstall(t)
  await withTemp(async (root) => {
    const layout = resolveLayout(root, 'test')
    const result = await collect(
      createInstance({
        layout,
        gameVersion: '1.20.1',
        loader: { kind: 'fabric', version: 'latest' },
      }),
    )
    assert.equal(result.playableVersionId, 'fabric-loader-0.16.7-1.20.1')
    assert.deepEqual(result.loader, { kind: 'fabric', version: '0.16.7' })
    assert.equal(existsSync(layout.mods), true)
  })
})
