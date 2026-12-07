import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  detectVersionIdentity,
  MARKER_FILE,
  readInstanceIdentity,
  writeInstanceIdentity,
} from './identity.js'

function withTemp(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'bp-identity-'))
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** 按官方启动器 / HMCL 的布局造一个版本目录。 */
function writeVersion(baseDir: string, versionId: string, json: Record<string, unknown>): void {
  const dir = join(baseDir, 'versions', versionId)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${versionId}.json`), JSON.stringify({ id: versionId, ...json }))
}

function read(dir: string): { components?: { uid?: string; version?: string }[] } {
  return JSON.parse(readFileSync(join(dir, MARKER_FILE), 'utf8')) as {
    components?: { uid?: string; version?: string }[]
  }
}

function component(dir: string, uid: string): string | undefined {
  return read(dir).components?.find((c) => c.uid === uid)?.version
}

test('写原版标记', () => {
  withTemp((dir) => {
    writeInstanceIdentity(dir, { gameVersion: '1.21.1' })
    assert.equal(component(dir, 'net.minecraft'), '1.21.1')
  })
})

test('先 setup 再装加载器：MC 版本不被抹掉', () => {
  withTemp((dir) => {
    writeInstanceIdentity(dir, { gameVersion: '1.21.1' })
    writeInstanceIdentity(dir, {
      gameVersion: '1.21.1',
      loader: { kind: 'fabric', version: '0.19.3' },
    })
    assert.equal(component(dir, 'net.minecraft'), '1.21.1')
    assert.equal(component(dir, 'net.fabricmc.fabric-loader'), '0.19.3')
  })
})

test('重跑 setup：已有加载器信息保留', () => {
  withTemp((dir) => {
    writeInstanceIdentity(dir, {
      gameVersion: '1.20.1',
      loader: { kind: 'forge', version: '47.2.0' },
    })
    writeInstanceIdentity(dir, { gameVersion: '1.20.1' })
    assert.equal(component(dir, 'net.minecraftforge'), '47.2.0')
  })
})

test('换加载器：旧加载器组件必须移除', () => {
  withTemp((dir) => {
    writeInstanceIdentity(dir, {
      gameVersion: '1.20.1',
      loader: { kind: 'fabric', version: '0.15.0' },
    })
    writeInstanceIdentity(dir, {
      gameVersion: '1.20.1',
      loader: { kind: 'forge', version: '47.2.0' },
    })
    // 残留的 Fabric 组件会让 scan 继续把实例判成 Fabric，新包的模组全被跳过
    assert.equal(component(dir, 'net.fabricmc.fabric-loader'), undefined)
    assert.equal(component(dir, 'net.minecraftforge'), '47.2.0')
  })
})

test('标记文件损坏时当作不存在，不让安装失败', () => {
  withTemp((dir) => {
    writeFileSync(join(dir, MARKER_FILE), '{ 坏掉的 json')
    writeInstanceIdentity(dir, { gameVersion: '1.20.1' })
    assert.equal(component(dir, 'net.minecraft'), '1.20.1')
  })
})

test('未知顶层字段不被覆盖（Prism 可能写了自己的东西）', () => {
  withTemp((dir) => {
    writeFileSync(
      join(dir, MARKER_FILE),
      JSON.stringify({ formatVersion: 1, components: [], name: 'keep me' }),
    )
    writeInstanceIdentity(dir, { gameVersion: '1.20.1' })
    const raw = JSON.parse(readFileSync(join(dir, MARKER_FILE), 'utf8')) as { name?: string }
    assert.equal(raw.name, 'keep me')
  })
})

test('读回身份：MC 版本与加载器来自同一份文件', () => {
  withTemp((dir) => {
    writeInstanceIdentity(dir, {
      gameVersion: '1.20.1',
      loader: { kind: 'neoforge', version: '21.1.264' },
    })
    assert.deepEqual(readInstanceIdentity(dir), {
      gameVersion: '1.20.1',
      loader: { kind: 'neoforge', version: '21.1.264' },
    })
  })
})

test('没有标记文件时返回空身份，不抛错', () => {
  withTemp((dir) => {
    assert.deepEqual(readInstanceIdentity(dir), {})
  })
})

test('没有 mmc-pack.json：从 versions/<id>/<id>.json 认出 MC 版本（issue #23）', () => {
  withTemp((dir) => {
    writeVersion(dir, '1.8.9', { type: 'release', mainClass: 'net.minecraft.client.main.Main' })
    assert.deepEqual(readInstanceIdentity(dir), { gameVersion: '1.8.9' })
  })
})

test('版本 JSON 的 libraries 里认出 Forge 与它的版本', () => {
  withTemp((dir) => {
    writeVersion(dir, '1.8.9-forge1.8.9-11.15.1.2318', {
      inheritsFrom: '1.8.9',
      mainClass: 'net.minecraft.launchwrapper.Launch',
      libraries: [{ name: 'net.minecraftforge:forge:11.15.1.2318' }],
    })
    assert.deepEqual(readInstanceIdentity(dir), {
      // MC 版本取 inheritsFrom：目录名里的 forge 后缀不是版本号
      gameVersion: '1.8.9',
      loader: { kind: 'forge', version: '11.15.1.2318' },
    })
  })
})

test('目标给的是 .minecraft 的父目录时也认得出', () => {
  withTemp((dir) => {
    writeVersion(join(dir, '.minecraft'), '1.20.1', { type: 'release' })
    assert.deepEqual(readInstanceIdentity(dir), { gameVersion: '1.20.1' })
  })
})

test('多个版本：带加载器的那份胜出，原版只是它的 inheritsFrom', () => {
  withTemp((dir) => {
    writeVersion(dir, '1.21.1', { type: 'release' })
    writeVersion(dir, '1.21.1-fabric0.16.9', {
      inheritsFrom: '1.21.1',
      libraries: [{ name: 'net.fabricmc:fabric-loader:0.16.9' }],
    })
    assert.deepEqual(readInstanceIdentity(dir), {
      gameVersion: '1.21.1',
      loader: { kind: 'fabric', version: '0.16.9' },
    })
  })
})

test('mmc-pack.json 优先于版本目录，不会被版本 JSON 覆盖', () => {
  withTemp((dir) => {
    writeInstanceIdentity(dir, {
      gameVersion: '1.20.1',
      loader: { kind: 'neoforge', version: '21.1.264' },
    })
    writeVersion(dir, '1.8.9', { type: 'release' })
    assert.deepEqual(readInstanceIdentity(dir), {
      gameVersion: '1.20.1',
      loader: { kind: 'neoforge', version: '21.1.264' },
    })
  })
})

test('版本目录里的坏 JSON 不影响其它候选', () => {
  withTemp((dir) => {
    const broken = join(dir, 'versions', 'broken')
    mkdirSync(broken, { recursive: true })
    writeFileSync(join(broken, 'broken.json'), '{ 不是 json')
    writeVersion(dir, '1.12.2', { type: 'release' })
    assert.deepEqual(readInstanceIdentity(dir), { gameVersion: '1.12.2' })
  })
})

test('detectVersionIdentity 带出版本目录名，launch/run 要用它', () => {
  withTemp((dir) => {
    writeVersion(dir, '1.8.9-forge1.8.9-11.15.1.2318', {
      inheritsFrom: '1.8.9',
      libraries: [{ name: 'net.minecraftforge:forge:11.15.1.2318' }],
    })
    const detected = detectVersionIdentity(dir)
    assert.equal(detected.versionId, '1.8.9-forge1.8.9-11.15.1.2318')
    assert.equal(detected.gameVersion, '1.8.9')
  })
})
