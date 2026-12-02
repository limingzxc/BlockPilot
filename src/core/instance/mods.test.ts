import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { BlockPilotError } from '../errors.js'
import {
  DISABLED_SUFFIX,
  findModsDir,
  isDisabled,
  normalizeModName,
  scanModsDir,
  setModEnabled,
} from './mods.js'

function withTemp(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'bp-mods-'))
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** 建一个带 mods/ 的实例目录，塞进给定的文件名。 */
function instanceWith(files: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'bp-mods-'))
  mkdirSync(join(dir, 'mods'), { recursive: true })
  for (const name of files) writeFileSync(join(dir, 'mods', name), 'jar')
  return dir
}

test('没有 mods 目录时返回空分组', () => {
  withTemp((dir) => {
    const scan = scanModsDir(dir)
    assert.equal(scan.dir, null)
    assert.deepEqual(scan.enabled, [])
    assert.deepEqual(scan.disabled, [])
  })
})

test('按后缀分组：禁用的不带 .disabled 后缀', () => {
  const dir = instanceWith(['sodium.jar', 'iris.jar.disabled', 'notes.txt'])
  try {
    const scan = scanModsDir(dir)
    assert.deepEqual(scan.enabled, ['sodium.jar'])
    assert.deepEqual(scan.disabled, ['iris.jar'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('裸 .minecraft/mods 也能找到', () => {
  withTemp((dir) => {
    mkdirSync(join(dir, '.minecraft', 'mods'), { recursive: true })
    writeFileSync(join(dir, '.minecraft', 'mods', 'a.jar'), 'jar')
    assert.equal(findModsDir(dir), join(dir, '.minecraft', 'mods'))
    assert.deepEqual(scanModsDir(dir).enabled, ['a.jar'])
  })
})

test('禁用：改名加后缀，返回新路径', () => {
  const dir = instanceWith(['sodium.jar'])
  try {
    const r = setModEnabled(dir, 'sodium.jar', false)
    assert.equal(r.changed, true)
    assert.equal(r.enabled, false)
    assert.equal(r.file, 'sodium.jar')
    assert.equal(r.path, join(dir, 'mods', `sodium.jar${DISABLED_SUFFIX}`))
    assert.equal(existsSync(join(dir, 'mods', 'sodium.jar')), false)
    assert.equal(existsSync(r.path), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('重复禁用是幂等的，不再动磁盘', () => {
  const dir = instanceWith(['sodium.jar'])
  try {
    setModEnabled(dir, 'sodium.jar', false)
    const again = setModEnabled(dir, 'sodium.jar', false)
    assert.equal(again.changed, false)
    assert.equal(again.enabled, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('启用回来：后缀去掉', () => {
  const dir = instanceWith(['sodium.jar'])
  try {
    setModEnabled(dir, 'sodium.jar', false)
    const r = setModEnabled(dir, `sodium.jar${DISABLED_SUFFIX}`, true)
    assert.equal(r.changed, true)
    assert.equal(r.path, join(dir, 'mods', 'sodium.jar'))
    assert.equal(existsSync(join(dir, 'mods', `sodium.jar${DISABLED_SUFFIX}`)), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('找不到的模组报 MOD_NOT_FOUND，不静默成功', () => {
  const dir = instanceWith([])
  try {
    assert.throws(
      () => setModEnabled(dir, 'nope.jar', false),
      (err: unknown) => err instanceof BlockPilotError && err.code === 'MOD_NOT_FOUND',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('没有 mods 目录时报 MODS_DIR_NOT_FOUND', () => {
  withTemp((dir) => {
    assert.throws(
      () => setModEnabled(dir, 'a.jar', false),
      (err: unknown) => err instanceof BlockPilotError && err.code === 'MODS_DIR_NOT_FOUND',
    )
  })
})

test('模组名不能逃出 mods 目录', () => {
  for (const bad of ['../evil.jar', 'sub/a.jar', '..', '']) {
    assert.throws(
      () => normalizeModName(bad),
      (err: unknown) => err instanceof BlockPilotError && err.code === 'BAD_MOD_NAME',
      `${bad} 应该被拒`,
    )
  }
})

test('省掉 .jar 也能用；带 .disabled 会归一到启用名', () => {
  assert.equal(normalizeModName('sodium'), 'sodium.jar')
  assert.equal(normalizeModName('sodium.jar.disabled'), 'sodium.jar')
  assert.equal(normalizeModName('  sodium.jar  '), 'sodium.jar')
})

test('后缀判断不区分大小写', () => {
  assert.equal(isDisabled('a.JAR.DISABLED'), true)
  assert.equal(isDisabled('a.jar'), false)
})
