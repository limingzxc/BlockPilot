import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

test('slug 预演只查元数据，不下载、不创建 root；实际下载纳入后台任务', async (t) => {
  const bytes = Buffer.from(
    zipSync({
      'modrinth.index.json': strToU8(
        JSON.stringify({
          formatVersion: 1,
          game: 'minecraft',
          versionId: '1',
          name: 'Fixture',
          files: [],
          dependencies: { minecraft: '1.20.1', 'fabric-loader': '0.16.7' },
        }),
      ),
    }),
  )
  const sha1 = createHash('sha1').update(bytes).digest('hex')
  const client = Buffer.from('verified client fixture')
  const clientSha1 = createHash('sha1').update(client).digest('hex')
  let downloads = 0
  const fetch = t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = String(input)
    if (url.endsWith('/project/demo-pack/version')) {
      return Response.json([
        {
          id: 'packv001',
          project_id: 'pack0001',
          name: 'Fixture',
          version_type: 'release',
          game_versions: ['1.20.1'],
          loaders: ['fabric'],
          dependencies: [],
          files: [
            {
              url: 'https://cdn.modrinth.com/demo.mrpack',
              filename: 'demo.mrpack',
              size: bytes.length,
              primary: true,
              hashes: { sha1 },
            },
          ],
        },
      ])
    }
    if (url === 'https://cdn.modrinth.com/demo.mrpack') {
      downloads += 1
      return new Response(bytes)
    }
    if (url.endsWith('version_manifest_v2.json')) {
      return Response.json({
        versions: [{ id: '1.20.1', url: 'https://piston-meta.mojang.com/test.json' }],
      })
    }
    if (url.endsWith('/test.json')) {
      return Response.json({
        id: '1.20.1',
        type: 'release',
        assets: '5',
        mainClass: 'test.Main',
        libraries: [],
        downloads: {
          client: {
            url: 'https://piston-data.mojang.com/client.jar',
            sha1: clientSha1,
            size: client.length,
          },
        },
      })
    }
    if (url.endsWith('/client.jar')) return new Response(client)
    if (url.endsWith('/versions/loader/1.20.1')) {
      return Response.json([{ loader: { version: '0.16.7', stable: true } }])
    }
    if (url.endsWith('/profile/json')) {
      return Response.json({
        id: 'fabric-loader-0.16.7-1.20.1',
        inheritsFrom: '1.20.1',
        mainClass: 'test.Main',
        libraries: [],
      })
    }
    throw new Error(`Unexpected request: ${url}`)
  })
  const base = tempRoot()
  const root = join(base, 'new-root')
  let startJob:
    | {
        run(job: { updateProgress(line: string): void }): { done: Promise<unknown>; cancel(): void }
      }
    | undefined
  const plugin = await loadPlugin(
    { root, allowWrite: true },
    {
      jobs: {
        start(job: NonNullable<typeof startJob>) {
          startJob = job
          return 'slug-job'
        },
      },
    },
  )
  try {
    const deploy = plugin.tools.find((tool) => tool.name === 'blockpilot_deploy')
    assert.ok(deploy)
    const exec = { signal: new AbortController().signal }
    const plan = (await deploy.execute({ packPath: 'demo-pack', dryRun: true }, exec)) as {
      kind: string
      written: boolean
      pack: { name: string; versionId: string; fileName: string }
    }
    assert.equal(plan.kind, 'remote-plan')
    assert.equal(plan.written, false)
    assert.equal(plan.pack.versionId, 'packv001')
    assert.equal(downloads, 0)
    assert.equal(existsSync(root), false)
    const calls = fetch.mock.callCount()
    assert.deepEqual(await deploy.execute({ packPath: 'demo-pack' }, exec), {
      kind: 'background',
      jobId: 'slug-job',
    })
    assert.equal(fetch.mock.callCount(), calls, '交给 job 之前不能开始查询或下载')
    assert.ok(startJob)
    const hooks = startJob.run({ updateProgress() {} })
    const outcome = (await hooks.done) as { status: string; result: string; detail?: string }
    assert.equal(outcome.status, 'completed', outcome.detail)
    assert.equal(JSON.parse(outcome.result).playableVersionId, 'fabric-loader-0.16.7-1.20.1')
    assert.equal(downloads, 1)
    assert.deepEqual(readFileSync(join(root, 'cache', 'packs', 'demo.mrpack')), bytes)
    const lock = JSON.parse(
      readFileSync(join(root, 'instances', 'default', '.blockpilot', 'lock.json'), 'utf8'),
    )
    assert.equal(lock.complete, true)
  } finally {
    await plugin.fiber.dispose()
    cleanup(base)
  }
})
