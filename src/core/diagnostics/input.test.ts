import assert from 'node:assert/strict'
import {
  closeSync,
  ftruncateSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { BlockPilotError } from '../errors.js'
import { assertInsideAllowedRoots, assertLogFile, assertModsDir, MAX_LOG_BYTES } from './input.js'

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'blockpilot-input-'))
}

function isCode(code: string): (err: unknown) => boolean {
  return (err: unknown) => err instanceof BlockPilotError && err.code === code
}

test('日志：接受 .log / .txt，拒绝其它扩展名', () => {
  const dir = tempDir()
  try {
    const log = join(dir, 'latest.log')
    const txt = join(dir, 'crash-2026-11-30.txt')
    const upper = join(dir, 'HS_ERR.LOG')
    const md = join(dir, 'notes.md')
    writeFileSync(log, '[12:00:00] hello')
    writeFileSync(txt, 'crash report')
    writeFileSync(upper, 'jvm crash')
    writeFileSync(md, 'nope')

    assert.equal(assertLogFile(log), log)
    assert.equal(assertLogFile(txt), txt)
    // 扩展名大小写不敏感
    assert.equal(assertLogFile(upper), upper)
    assert.throws(() => assertLogFile(md), isCode('BAD_LOG'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('日志：不存在给 LOG_NOT_FOUND，目录给 BAD_LOG', () => {
  const dir = tempDir()
  try {
    assert.throws(() => assertLogFile(join(dir, 'missing.log')), isCode('LOG_NOT_FOUND'))
    const sub = join(dir, 'logs.log')
    mkdirSync(sub)
    assert.throws(() => assertLogFile(sub), isCode('BAD_LOG'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('日志：超过上限不读盘，直接 LOG_TOO_LARGE', () => {
  const dir = tempDir()
  try {
    const huge = join(dir, 'huge.log')
    const fd = openSync(huge, 'w')
    try {
      // 稀疏文件：不实际写 21 MB，只把长度撑到上限以上
      ftruncateSync(fd, MAX_LOG_BYTES + 1)
    } finally {
      closeSync(fd)
    }
    assert.throws(() => assertLogFile(huge), isCode('LOG_TOO_LARGE'))
    // 上限可以调大：调用方明确知道自己在读什么
    assert.equal(assertLogFile(huge, { maxBytes: MAX_LOG_BYTES * 2 }), huge)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('允许目录：根目录本身与后代放行，外部拒绝', () => {
  const dir = tempDir()
  try {
    const root = join(dir, 'instances')
    const inside = join(root, 'default', 'logs')
    mkdirSync(inside, { recursive: true })

    assert.equal(assertInsideAllowedRoots(root, [root]), root)
    assert.equal(assertInsideAllowedRoots(inside, [root]), inside)
    assert.throws(
      () => assertInsideAllowedRoots(join(dir, 'outside'), [root]),
      isCode('PATH_OUTSIDE_ALLOWED_ROOTS'),
    )
    // 没有配允许目录时不额外收紧
    assert.equal(assertInsideAllowedRoots(join(dir, 'outside')), join(dir, 'outside'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('允许目录：符号链接不能把路径指到外面（绕过防护）', (t) => {
  const dir = tempDir()
  try {
    const root = join(dir, 'instances')
    const outside = join(dir, 'outside')
    mkdirSync(root, { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, 'secret.log'), 'token=leaked')

    const link = join(root, 'escape')
    try {
      // junction 在 Windows 上不需要管理员权限；其它平台忽略 type
      symlinkSync(outside, link, 'junction')
    } catch {
      t.skip('这个平台不允许创建目录链接')
      return
    }

    // 字面路径在 root 内，真实路径在 root 外
    assert.throws(
      () => assertLogFile(join(link, 'secret.log'), { allowedRoots: [root] }),
      isCode('PATH_OUTSIDE_ALLOWED_ROOTS'),
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mods 目录：存在、是目录、在允许目录内', () => {
  const dir = tempDir()
  try {
    const root = join(dir, 'instance')
    const mods = join(root, 'mods')
    mkdirSync(mods, { recursive: true })
    const file = join(root, 'mods.txt')
    writeFileSync(file, 'nope')

    assert.equal(assertModsDir(mods, { allowedRoots: [root] }), mods)
    assert.throws(() => assertModsDir(file), isCode('BAD_MODS_DIR'))
    assert.throws(() => assertModsDir(join(root, 'missing')), isCode('MODS_DIR_NOT_FOUND'))
    assert.throws(
      () => assertModsDir(join(dir, 'elsewhere'), { allowedRoots: [root] }),
      isCode('PATH_OUTSIDE_ALLOWED_ROOTS'),
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
