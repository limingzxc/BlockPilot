import assert from 'node:assert/strict'
import {
  closeSync,
  ftruncateSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { BlockPilotToolError } from '../src/adapter/errors.js'
import {
  assertInsideAny,
  assertInsideRoot,
  assertLogFile,
  assertModsDir,
  assertReadableTarget,
  MAX_LOG_BYTES,
} from '../src/adapter/guard.js'

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'blockpilot-guard-'))
}

test('assertLogFile enforces extension and size', () => {
  const dir = tempDir()
  try {
    const bad = join(dir, 'notes.md')
    writeFileSync(bad, 'nope')
    assert.throws(
      () => assertLogFile(bad),
      (error: unknown) => error instanceof BlockPilotToolError && error.code === 'BAD_LOG',
    )

    const huge = join(dir, 'huge.log')
    const fd = openSync(huge, 'w')
    try {
      // 稀疏文件：不实际写 21 MB，只把长度撑到上限以上
      ftruncateSync(fd, MAX_LOG_BYTES + 1)
    } finally {
      closeSync(fd)
    }
    assert.throws(
      () => assertLogFile(huge),
      (error: unknown) => error instanceof BlockPilotToolError && error.code === 'LOG_TOO_LARGE',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('assertReadableTarget rejects unsupported file types', () => {
  const dir = tempDir()
  try {
    const bad = join(dir, 'pack.txt')
    writeFileSync(bad, 'nope')
    assert.throws(
      () => assertReadableTarget(bad),
      (error: unknown) => error instanceof BlockPilotToolError && error.code === 'BAD_TARGET',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('assertInsideAny allows the root and descendants, rejects outsiders', () => {
  const dir = tempDir()
  try {
    const child = join(dir, 'instances', 'default')
    mkdirSync(child, { recursive: true })

    assert.doesNotThrow(() => assertInsideAny(dir, [dir]))
    assert.doesNotThrow(() => assertInsideAny(child, [dir]))
    assert.throws(
      () => assertInsideAny(join(dir, '..', 'outside'), [dir]),
      (error: unknown) =>
        error instanceof BlockPilotToolError && error.code === 'PATH_OUTSIDE_ALLOWED_ROOTS',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('assertModsDir maps core input codes to tool errors', () => {
  const dir = tempDir()
  try {
    const mods = join(dir, 'instance', 'mods')
    mkdirSync(mods, { recursive: true })
    assert.equal(assertModsDir(mods), mods)

    assert.throws(
      () => assertModsDir(join(dir, 'instance', 'missing')),
      (error: unknown) =>
        error instanceof BlockPilotToolError && error.code === 'MODS_DIR_NOT_FOUND',
    )
    assert.throws(
      () => assertModsDir(mods, [join(dir, 'elsewhere')]),
      (error: unknown) =>
        error instanceof BlockPilotToolError && error.code === 'PATH_OUTSIDE_ALLOWED_ROOTS',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('assertInsideRoot allows writes under the game root only', () => {
  const dir = tempDir()
  try {
    const gameDir = join(dir, 'instances', 'default')
    mkdirSync(gameDir, { recursive: true })

    assert.doesNotThrow(() => assertInsideRoot(gameDir, dir))
    assert.throws(
      () => assertInsideRoot(join(dir, '..', 'outside'), dir),
      (error: unknown) =>
        error instanceof BlockPilotToolError && error.code === 'PATH_OUTSIDE_ROOT',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
