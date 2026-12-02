import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { BlockPilotError } from '../errors.js'
import { deleteInstance, measureInstance } from './delete.js'

function withTemp(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'bp-del-'))
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function makeInstance(root: string, id: string): string {
  const dir = join(root, 'instances', id)
  mkdirSync(join(dir, 'mods'), { recursive: true })
  writeFileSync(join(dir, 'mods', 'a.jar'), 'x'.repeat(100))
  writeFileSync(join(dir, 'mmc-pack.json'), '{}')
  return dir
}

test('量出文件数与字节数', () => {
  withTemp((root) => {
    const dir = makeInstance(root, 'fo')
    const f = measureInstance(dir)
    assert.equal(f.files, 2)
    assert.equal(f.bytes, 102)
  })
})

test('删除实例目录，返回体积', () => {
  withTemp((root) => {
    const dir = makeInstance(root, 'fo')
    const f = deleteInstance(root, 'fo')
    assert.equal(f.files, 2)
    assert.equal(existsSync(dir), false)
    // 兄弟实例不受影响
    const other = makeInstance(root, 'bar')
    assert.equal(existsSync(other), true)
  })
})

test('实例不存在时报 INSTANCE_DIR_MISSING', () => {
  withTemp((root) => {
    assert.throws(
      () => deleteInstance(root, 'nope'),
      (err: unknown) => err instanceof BlockPilotError && err.code === 'INSTANCE_DIR_MISSING',
    )
  })
})

test('名字不能逃出 instances/', () => {
  withTemp((root) => {
    mkdirSync(join(root, 'outside'), { recursive: true })
    for (const bad of ['..', '../outside', 'a/b']) {
      assert.throws(() => deleteInstance(root, bad), `应该拒绝 ${bad}`)
    }
    assert.equal(existsSync(join(root, 'outside')), true)
  })
})
