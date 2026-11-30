/**
 * 市场索引守卫。
 *
 * `site/index.json` 是手工维护的：发版后补一条版本、填真实发布时间。这条链上没有
 * 别的检查，错了会直接部署到 GitHub Pages 被所有用户读到。这里把能离线判断的
 * 部分固定下来——版本合法性、时间戳、engines 与包清单一致、图标可用。
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { compare, valid, validRange } from 'semver'

interface IndexEntry {
  name: string
  icon?: string
  homepage?: string
  repository?: { url?: string }
  versions: Array<{
    version: string
    publishTimestamp: number
    source?: { type?: string }
    engines?: { dsh?: string }
  }>
}

const siteDir = new URL('../site/', import.meta.url)
const index = JSON.parse(readFileSync(new URL('index.json', siteDir), 'utf8')) as {
  format?: number
  title?: { en?: string }
  plugins?: IndexEntry[]
}
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  name: string
  version: string
  engines: { dsh: string }
}

const entry = index.plugins?.find((p) => p.name === pkg.name)

test('索引格式与包名对得上', () => {
  assert.equal(index.format, 1)
  assert.ok(index.title?.en, 'title.en 缺失，卡片没有标题')
  assert.ok(entry !== undefined, `索引里没有 ${pkg.name}`)
})

test('每个版本都有合法 semver、真实时间戳与 npm 来源', () => {
  assert.ok((entry?.versions.length ?? 0) > 0, '一个版本都没有')
  for (const v of entry?.versions ?? []) {
    assert.ok(valid(v.version), `${v.version} 不是合法 semver`)
    assert.ok(
      Number.isInteger(v.publishTimestamp) && v.publishTimestamp > 0,
      `${v.version} 的 publishTimestamp 必须是正整数；0 是占位值`,
    )
    assert.equal(v.source?.type, 'npm', `${v.version} 的 source.type 应为 npm`)
  }
})

test('索引不超前于代码，最新版本与清单同 engines', () => {
  const versions = (entry?.versions ?? []).map((v) => v.version).sort(compare)
  const latest = versions.at(-1)
  assert.ok(latest !== undefined)
  assert.ok(
    validRange(pkg.engines.dsh) !== null,
    `package.json 的 engines.dsh 不是合法范围：${pkg.engines.dsh}`,
  )
  // 索引写了还没发的版本，用户点安装会拿到 404；包版本更新但索引未补是正常中间态。
  assert.ok(
    compare(pkg.version, latest) >= 0,
    `索引最新版 ${latest} 高于 package.json 的 ${pkg.version}：先发版，再补索引`,
  )
  const listed = entry?.versions.find((v) => v.version === pkg.version)
  if (listed !== undefined) {
    assert.equal(
      listed.engines?.dsh,
      pkg.engines.dsh,
      '索引条目与 package.json 的 engines.dsh 不一致，DSH 会按索引值判断兼容',
    )
  }
})

test('图标是站内相对路径且不超限', () => {
  const icon = entry?.icon ?? ''
  assert.ok(icon.length > 0, 'icon 缺失')
  assert.ok(!/^[a-z]+:/i.test(icon), 'icon 应为相对路径，绝对地址必须 https')
  const path = new URL(icon, siteDir)
  assert.ok(existsSync(path), `图标不存在：${icon}`)
  const { size } = statSync(path)
  assert.ok(size > 0 && size <= 32 * 1024, `图标 ${size} B，超过 32 KiB`)
})

test('homepage 与 repository 指向源码仓库', () => {
  assert.match(entry?.homepage ?? '', /^https:\/\//, 'homepage 必须是 https')
  assert.match(entry?.repository?.url ?? '', /^https:\/\//, 'repository.url 必须是 https')
})
