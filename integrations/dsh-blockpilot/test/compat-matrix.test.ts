/**
 * 兼容矩阵守卫。
 *
 * README 的 `| 0.3.x | 0.1.x | 0.2.x |` 是用户判断「插件配哪个核心、跑在哪条 DSH 线」
 * 的唯一入口，但三个格子各自对应另一处事实：核心依赖范围、插件自身版本、`engines.dsh`。
 * 任意一处先改，矩阵就会撒谎。这里把三者钉在一起。
 *
 * 开发态 `dependencies.blockpilot` 是 `file:../..`，不能当 semver 读；核心范围以
 * README 自述的那句 `插件依赖 \`blockpilot ~0.4.1\`` 为准，发布时 prepublishOnly
 * 会强制依赖也是这个范围。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { minVersion, Range } from 'semver'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string
  dependencies: Record<string, string>
  engines: { dsh: string }
}

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')

function matrixRow(): [string, string, string] {
  const section = readme.split('## 兼容矩阵')[1]?.split('\n## ')[0] ?? ''
  const lines = section
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|'))
  const header = lines.findIndex((line) => line.startsWith('| blockpilot'))
  assert.ok(header >= 0, '兼容矩阵缺少表头')
  const cells = (lines[header + 2] ?? '')
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())
  assert.equal(cells.length, 3, `矩阵行应有 3 列：${cells.join(' / ')}`)
  return cells as [string, string, string]
}

function minorOf(version: string): string {
  const [major = '', minor = ''] = version.split('.')
  return `${major}.${minor}.x`
}

test('核心列与声明的依赖范围一致', () => {
  const [coreCell] = matrixRow()
  const declared = /插件依赖 `blockpilot ([^`]+)`/.exec(readme)?.[1]
  assert.ok(declared !== undefined, 'README 缺少「插件依赖 `blockpilot …`」这句')
  const lowest = minVersion(declared)
  assert.ok(lowest !== null, `无法解析 ${declared}`)
  assert.equal(coreCell, minorOf(lowest.version), `矩阵写 ${coreCell}，依赖范围是 ${declared}`)

  const dependency = pkg.dependencies.blockpilot
  if (dependency !== undefined && !dependency.startsWith('file:')) {
    assert.equal(
      dependency,
      declared,
      `发布形态的依赖 ${dependency} 与 README 自述的 ${declared} 不一致`,
    )
  }
})

test('插件列与自身版本的 major.minor 一致', () => {
  const [, pluginCell] = matrixRow()
  assert.equal(
    pluginCell,
    minorOf(pkg.version),
    `矩阵写 ${pluginCell}，package.json 是 ${pkg.version}`,
  )
})

test('DSH 列覆盖 engines.dsh 的整段范围', () => {
  const [, , dshCell] = matrixRow()
  const lowest = minVersion(pkg.engines.dsh)
  assert.ok(lowest !== null, `engines.dsh 无法解析：${pkg.engines.dsh}`)
  assert.equal(
    dshCell,
    minorOf(lowest.version),
    `矩阵写 ${dshCell}，engines.dsh 最低版是 ${lowest.version}`,
  )

  // 上界必须正好是矩阵声明的下一个 minor；写成 <0.4.0 而矩阵仍是 0.2.x 会漏判。
  for (const set of new Range(pkg.engines.dsh).set) {
    const uppers = set.filter((comparator) => comparator.operator === '<')
    assert.ok(uppers.length > 0, 'engines.dsh 缺少上界')
    for (const comparator of uppers) {
      const expected = `${comparator.semver.major}.${comparator.semver.minor - 1}.x`
      assert.equal(
        dshCell,
        expected,
        `engines.dsh 的上界 ${comparator.semver.version} 与矩阵 ${dshCell} 不一致`,
      )
    }
  }
})
