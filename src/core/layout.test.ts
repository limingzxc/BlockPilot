import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'

import { LayoutError, resolveAdoptedLayout, resolveLayout } from './layout.js'

function withTemp(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'bp-layout-'))
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('root 不存在：允许，安装时创建', () => {
  withTemp((dir) => {
    const layout = resolveLayout(join(dir, 'not-yet'), 'inst')
    assert.equal(layout.instanceId, 'inst')
  })
})

test('root 是目录：正常解析', () => {
  withTemp((dir) => {
    const layout = resolveLayout(dir)
    assert.equal(layout.gameDir, join(dir, 'instances', 'default'))
  })
})

test('root 是文件：抛 LayoutError，而不是让 mkdir 在第三步失败', () => {
  withTemp((dir) => {
    const file = join(dir, 'mc.txt')
    writeFileSync(file, 'x')
    assert.throws(
      () => resolveLayout(file),
      (err: unknown) => {
        assert.ok(err instanceof LayoutError)
        assert.match(err.message, /不是文件夹/)
        return true
      },
    )
  })
})

test('实例名不能为空：空串会让 gameDir 变成 instances/ 本身', () => {
  withTemp((dir) => {
    assert.throws(
      () => resolveLayout(dir, ''),
      (err: unknown) => {
        assert.ok(err instanceof LayoutError)
        assert.match(err.message, /不能为空/)
        return true
      },
    )
  })
})

test('实例名不能逃出 instances：../ 与路径分隔符一并拒绝', () => {
  withTemp((dir) => {
    for (const bad of ['..', '../x', '../../x', 'a/b', 'a\\b', 'D:/tmp/x']) {
      assert.throws(
        () => resolveLayout(dir, bad),
        (err: unknown) => err instanceof LayoutError,
        `应拒绝 ${bad}`,
      )
    }
  })
})

test('正常实例名照旧', () => {
  withTemp((dir) => {
    for (const ok of ['fo', 'my-instance', '实例_1', 'a.b']) {
      const l = resolveLayout(dir, ok)
      assert.equal(l.gameDir, join(dir, 'instances', ok))
    }
  })
})

test('接管目录：共享资源在目录里，root 仍是 BlockPilot 的数据根（issue #24）', () => {
  withTemp((dir) => {
    const gameDir = join(dir, 'mc', '.minecraft')
    mkdirSync(join(gameDir, 'versions', '1.8.9'), { recursive: true })
    const l = resolveAdoptedLayout(join(dir, 'bp'), gameDir)

    assert.equal(l.gameDir, gameDir)
    assert.equal(l.instanceId, basename(gameDir))
    // 不搬文件：libraries / assets / versions 全在用户自己的目录下
    assert.equal(l.libraries, join(gameDir, 'libraries'))
    assert.equal(l.assets, join(gameDir, 'assets'))
    assert.equal(l.versions, join(gameDir, 'versions'))
    assert.equal(l.clientJar('1.8.9'), join(gameDir, 'versions', '1.8.9', '1.8.9.jar'))
    assert.equal(l.versionJson('1.8.9'), join(gameDir, 'versions', '1.8.9', '1.8.9.json'))
    // 账号、缓存、自动装的 Java 不该写进用户的游戏目录
    assert.equal(l.root, join(dir, 'bp'))
  })
})

test('接管目录：natives 目录按实际存在的那个挑', () => {
  withTemp((dir) => {
    const gameDir = join(dir, '.minecraft')
    // HMCL / 老 installer 的命名
    mkdirSync(join(gameDir, 'versions', '1.8.9', 'natives-windows-x86_64'), { recursive: true })
    // 官方启动器的命名
    mkdirSync(join(gameDir, 'versions', '1.12.2', 'natives'), { recursive: true })
    const l = resolveAdoptedLayout(dir, gameDir, 'win32')

    assert.equal(
      l.nativesDir('1.8.9'),
      join(gameDir, 'versions', '1.8.9', 'natives-windows-x86_64'),
    )
    assert.equal(l.nativesDir('1.12.2'), join(gameDir, 'versions', '1.12.2', 'natives'))
    // 都没有时给官方布局的路径，launch 只把它拼进 -Djava.library.path
    assert.equal(l.nativesDir('1.20.1'), join(gameDir, 'versions', '1.20.1', 'natives'))
  })
})

test('接管目录：没有 versions/ 的目录直接拒绝，并指向正确的入口', () => {
  withTemp((dir) => {
    // BlockPilot 自己的实例：共享资源在 <root> 下，不是 --dir 的菜
    mkdirSync(join(dir, 'instances', 'fo'), { recursive: true })
    assert.throws(
      () => resolveAdoptedLayout(dir, join(dir, 'instances', 'fo')),
      (err: unknown) =>
        err instanceof LayoutError &&
        /没有 versions\//.test(err.message) &&
        err.hint !== undefined &&
        /--instance/.test(err.hint),
    )
  })
})

test('接管目录：目录不存在或给的是文件时报 LayoutError', () => {
  withTemp((dir) => {
    assert.throws(
      () => resolveAdoptedLayout(dir, join(dir, 'nope')),
      (err: unknown) => err instanceof LayoutError && /不存在/.test(err.message),
    )
    const file = join(dir, 'mc.txt')
    writeFileSync(file, 'x')
    assert.throws(
      () => resolveAdoptedLayout(dir, file),
      (err: unknown) => err instanceof LayoutError && /目录/.test(err.message),
    )
  })
})
