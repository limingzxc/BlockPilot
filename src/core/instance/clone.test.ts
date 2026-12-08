import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { BlockPilotError } from '../errors.js'
import { collect } from '../events/operation.js'
import { CLONE_SKIP, createClone } from './clone.js'
import { writeInstanceIdentity } from './identity.js'

function withTemp(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'bp-clone-'))
  return fn(dir).finally(() => rmSync(dir, { recursive: true, force: true }))
}

function makeInstance(root: string, id: string): string {
  const dir = join(root, 'instances', id)
  mkdirSync(join(dir, 'mods'), { recursive: true })
  mkdirSync(join(dir, 'config'), { recursive: true })
  mkdirSync(join(dir, 'saves', 'world'), { recursive: true })
  mkdirSync(join(dir, 'logs'), { recursive: true })
  mkdirSync(join(dir, 'natives', '1.21.1'), { recursive: true })
  writeFileSync(join(dir, 'mods', 'a.jar'), 'jar')
  writeFileSync(join(dir, 'mods', 'b.jar.disabled'), 'jar')
  writeFileSync(join(dir, 'config', 'x.toml'), 'cfg')
  writeFileSync(join(dir, 'options.txt'), 'opt')
  writeFileSync(join(dir, 'saves', 'world', 'level.dat'), 'save')
  writeFileSync(join(dir, 'logs', 'latest.log'), 'log')
  writeFileSync(join(dir, 'natives', '1.21.1', 'lwjgl.dll'), 'dll')
  writeInstanceIdentity(dir, {
    gameVersion: '1.21.1',
    loader: { kind: 'fabric', version: '0.19.3' },
  })
  return dir
}

test('复制配置、模组与原生库，跳过 saves / logs', async () => {
  await withTemp(async (root) => {
    makeInstance(root, 'src')
    const r = await collect(createClone({ root, from: 'src', to: 'dst' }))

    const dst = join(root, 'instances', 'dst')
    assert.equal(r.dir, dst)
    assert.equal(readFileSync(join(dst, 'config', 'x.toml'), 'utf8'), 'cfg')
    assert.equal(readFileSync(join(dst, 'options.txt'), 'utf8'), 'opt')
    assert.equal(existsSync(join(dst, 'mods', 'a.jar')), true)
    // 禁用状态原样保留：后缀是磁盘事实
    assert.equal(existsSync(join(dst, 'mods', 'b.jar.disabled')), true)
    assert.equal(existsSync(join(dst, 'mmc-pack.json')), true)

    assert.equal(existsSync(join(dst, 'saves')), false)
    assert.equal(existsSync(join(dst, 'logs')), false)
    assert.equal(readFileSync(join(dst, 'natives', '1.21.1', 'lwjgl.dll'), 'utf8'), 'dll')
    // 只报真实存在过的目录；crash-reports 没建，就不会出现在跳过清单里
    assert.deepEqual([...r.skipped].sort(), ['logs', 'saves'])
    assert.ok(CLONE_SKIP.includes('crash-reports'))
  })
})

test('源实例不存在：INSTANCE_DIR_MISSING', async () => {
  await withTemp(async (root) => {
    await assert.rejects(
      () => collect(createClone({ root, from: 'nope', to: 'dst' })),
      (err: unknown) => err instanceof BlockPilotError && err.code === 'INSTANCE_DIR_MISSING',
    )
  })
})

test('目标已存在：INSTANCE_EXISTS，不覆盖', async () => {
  await withTemp(async (root) => {
    makeInstance(root, 'src')
    const dst = makeInstance(root, 'dst')
    writeFileSync(join(dst, 'keep.txt'), 'keep')

    await assert.rejects(
      () => collect(createClone({ root, from: 'src', to: 'dst' })),
      (err: unknown) => err instanceof BlockPilotError && err.code === 'INSTANCE_EXISTS',
    )
    assert.equal(readFileSync(join(dst, 'keep.txt'), 'utf8'), 'keep')
  })
})

test('名字不能逃出 instances/', async () => {
  await withTemp(async (root) => {
    makeInstance(root, 'src')
    mkdirSync(join(root, 'outside'), { recursive: true })
    for (const bad of ['..', '../outside', 'a/b']) {
      await assert.rejects(
        () => collect(createClone({ root, from: 'src', to: bad })),
        `应该拒绝 ${bad}`,
      )
    }
  })
})
