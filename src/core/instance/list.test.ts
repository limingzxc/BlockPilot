import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { writeInstanceIdentity } from './identity.js'
import { listInstances } from './list.js'
import { DISABLED_SUFFIX } from './mods.js'

function withTemp(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'bp-list-'))
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function makeInstance(root: string, id: string): string {
  const dir = join(root, 'instances', id)
  mkdirSync(join(dir, 'mods'), { recursive: true })
  return dir
}

function writeLock(dir: string, complete: boolean): void {
  mkdirSync(join(dir, '.blockpilot'), { recursive: true })
  writeFileSync(
    join(dir, '.blockpilot', 'lock.json'),
    JSON.stringify({
      version: 1,
      pack: { name: 'x', kind: 'mrpack', file: 'x.mrpack' },
      target: { gameVersion: '1.21.1', loader: { kind: 'fabric', version: '0.19.3' } },
      complete,
      updatedAt: '2026-12-01T00:00:00.000Z',
      files: [],
    }),
  )
}

test('根目录没建过时返回空列表，不抛错', () => {
  withTemp((root) => {
    assert.deepEqual(listInstances(root), [])
  })
})

test('读身份、数模组、按名字排序', () => {
  withTemp((root) => {
    const b = makeInstance(root, 'beta')
    writeFileSync(join(b, 'mods', 'sodium.jar'), 'jar')
    writeFileSync(join(b, 'mods', `iris.jar${DISABLED_SUFFIX}`), 'jar')

    const a = makeInstance(root, 'alpha')
    writeInstanceIdentity(a, {
      gameVersion: '1.20.1',
      loader: { kind: 'forge', version: '47.3.22' },
    })

    const list = listInstances(root)
    assert.deepEqual(
      list.map((i) => i.id),
      ['alpha', 'beta'],
    )

    const alpha = list[0]
    assert.equal(alpha?.gameVersion, '1.20.1')
    assert.deepEqual(alpha?.loader, { kind: 'forge', version: '47.3.22' })
    assert.equal(alpha?.enabledMods, 0)

    const beta = list[1]
    // 没有 mmc-pack.json：身份是 unknown，不是报错
    assert.equal(beta?.gameVersion, 'unknown')
    assert.deepEqual(beta?.loader, { kind: 'vanilla', version: 'unknown' })
    assert.equal(beta?.enabledMods, 1)
    assert.equal(beta?.disabledMods, 1)
  })
})

test('lock 状态：完整 / 未完成 / 损坏 / 没有', () => {
  withTemp((root) => {
    const complete = makeInstance(root, 'a')
    writeLock(complete, true)

    const incomplete = makeInstance(root, 'b')
    writeLock(incomplete, false)

    const corrupt = makeInstance(root, 'c')
    mkdirSync(join(corrupt, '.blockpilot'), { recursive: true })
    writeFileSync(join(corrupt, '.blockpilot', 'lock.json'), '{ not json')

    makeInstance(root, 'd')

    const states = listInstances(root).map((i) => [i.id, i.lock])
    assert.deepEqual(states, [
      ['a', 'complete'],
      ['b', 'incomplete'],
      ['c', 'corrupt'],
      ['d', null],
    ])
  })
})

test('instances/ 下的普通文件不算实例', () => {
  withTemp((root) => {
    makeInstance(root, 'real')
    writeFileSync(join(root, 'instances', 'stray.txt'), 'x')
    assert.deepEqual(
      listInstances(root).map((i) => i.id),
      ['real'],
    )
  })
})
