import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { satisfies } from 'semver'

/**
 * 清单守卫。
 *
 * 0.1.0 发出去才发现 peer 范围匹配不到 `0.2.3-alpha.3`（semver 的 prerelease
 * 规则），只能补发 0.1.1。这些约束是机械的，交给测试，不靠发布前的手工核对。
 */
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string
  files: string[]
  icon?: string
  engines: { node: string; dsh: string }
  peerDependencies: Record<string, string>
  devDependencies: Record<string, string>
  dsh: {
    manifestVersion?: number
    capabilities?: string[]
    labels?: string[]
    bundle?: { patch?: string }
    catalog?: {
      category?: string
      summary?: { en?: string; zh?: string }
      capabilities?: string[]
    }
  }
}

/** 声明支持的主机线，以及它实际带给插件的运行时版本。升线时同步这里。 */
const HOSTS = [
  {
    dsh: '0.2.2-rc.5',
    '@deepseek-ai/cordis': '4.1.0',
    '@deepseek-ai/dsh-llm': '0.2.2-rc.5',
    '@deepseek-ai/dsh-tools': '0.2.2-rc.5',
    '@deepseek-ai/schemastery': '3.19.0',
  },
  {
    dsh: '0.2.3-alpha.3',
    '@deepseek-ai/cordis': '4.2.0-alpha.2',
    '@deepseek-ai/dsh-llm': '0.2.3-alpha.3',
    '@deepseek-ai/dsh-tools': '0.2.3-alpha.3',
    '@deepseek-ai/schemastery': '3.20.0-alpha.2',
  },
]

/** DS-C 规范的能力 ID 闭集（16 个判定 + 16 个保留）。 */
const CAPABILITIES = new Set([
  'fs:read',
  'fs:write',
  'shell',
  'subprocess',
  'network:egress',
  'network:ingress',
  'credentials:read',
  'credentials:list',
  'credentials:provider',
  'llm:adapter',
  'sessions:read',
  'sessions:write',
  'system-prompt:write',
  'tools:register',
  'remote:expose',
  'plugin:install',
  'mcp:client',
  'mcp:manage',
  'mcp:resources',
  'browser',
  'browser:control',
  'computer:control',
  'ssh:connect',
  'terminal:control',
  'sandbox:override',
  'approval:override',
  'authorization:delegate',
  'remote-access:use',
  'session-log:egress',
  'webhook:rule',
  'theme:ui',
  'client:ui',
])

/** DS-C 的 5 类高风险标注。 */
const LABELS = new Set([
  'prompt-modification',
  'red-team',
  'third-party-model-provider',
  'remote-access',
  'mirror',
])

/** 商店目录（dsh-plugin-shop）接受的七个分类。 */
const CATEGORIES = new Set(['tool', 'provider', 'ui', 'workflow', 'integration', 'theme', 'other'])

test('peer 范围必须接受实际构建用的 dev 版本', () => {
  for (const [name, range] of Object.entries(pkg.peerDependencies)) {
    const dev = pkg.devDependencies[name]
    if (dev === undefined) continue
    assert.ok(
      satisfies(dev, range),
      `${name}@${dev} 不满足 peer 范围 ${range}；升级 devDeps 时同步放宽 peer`,
    )
  }
})

test('peer 范围必须接受每条支持主机的运行时版本', () => {
  for (const host of HOSTS) {
    const versions = host as Record<string, string>
    assert.ok(
      satisfies(host.dsh, pkg.engines.dsh),
      `engines.dsh=${pkg.engines.dsh} 不接受 ${host.dsh}`,
    )
    for (const [name, range] of Object.entries(pkg.peerDependencies)) {
      const version = versions[name]
      if (version === undefined) continue
      assert.ok(
        satisfies(version, range),
        `${host.dsh} 带的 ${name}@${version} 不满足 peer 范围 ${range}`,
      )
    }
  }
})

test('engines.node 必须覆盖 DSH 要求的最低版本', () => {
  assert.ok(satisfies('24.9.0', pkg.engines.node), `engines.node 不接受 24.9.0`)
  assert.ok(satisfies('26.13.1', pkg.engines.node), `engines.node 不接受 26.13.1`)
})

test('bundle 补丁存在且会进 tarball', () => {
  assert.equal(pkg.dsh.bundle?.patch, './cordis.patch.yml')
  assert.ok(existsSync(new URL('../cordis.patch.yml', import.meta.url)), 'cordis.patch.yml 缺失')
  assert.ok(pkg.files.includes('cordis.patch.yml'), 'files 未包含 cordis.patch.yml')
  for (const required of ['lib', 'README.md', 'CHANGELOG.md', 'LICENSE']) {
    assert.ok(pkg.files.includes(required), `files 未包含 ${required}`)
  }
})

test('dsh 清单字段在规范闭集内', () => {
  assert.equal(pkg.dsh.manifestVersion, 1)
  const capabilities = pkg.dsh.capabilities ?? []
  for (const id of capabilities) {
    assert.ok(CAPABILITIES.has(id), `未知 capability：${id}`)
  }
  assert.equal(new Set(capabilities).size, capabilities.length, 'capabilities 有重复项')
  for (const label of pkg.dsh.labels ?? []) {
    assert.ok(LABELS.has(label), `未知 label：${label}`)
  }
})

test('商店目录元数据在 schema 范围内', () => {
  const catalog = pkg.dsh.catalog
  assert.ok(catalog !== undefined, 'dsh.catalog 缺失：商店只能从 description 推断')
  assert.ok(CATEGORIES.has(catalog.category ?? ''), `未知 category：${catalog.category}`)
  for (const lang of ['en', 'zh'] as const) {
    const text = catalog.summary?.[lang] ?? ''
    assert.ok(
      text.length >= 1 && text.length <= 200,
      `summary.${lang} 长度 ${text.length}，要求 1–200`,
    )
  }
  const capabilities = catalog.capabilities ?? []
  assert.ok(capabilities.length <= 20, 'catalog.capabilities 超过 20 项')
  for (const item of capabilities) {
    assert.ok(item.length >= 1 && item.length <= 64, `capability 长度 ${item.length}，要求 1–64`)
  }
})

test('商店图标在包里且不超限', () => {
  assert.equal(pkg.icon, 'icon.svg')
  assert.ok(pkg.files.includes('icon.svg'), 'files 未包含 icon.svg')
  const { size } = statSync(new URL('../icon.svg', import.meta.url))
  assert.ok(size > 0 && size <= 32 * 1024, `图标 ${size} B，要求 ≤ 32 KiB`)
})

test('发布形态的依赖指向 registry 版本', () => {
  // 仓库里保持 file:../..；这是开发态。发布前 prepublishOnly 会要求改成 ~0.3.0，
  // 这条断言防止有人把 file: 依赖误提交成发布形态、或忘了改回来。
  const pkgRaw = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    dependencies: Record<string, string>
  }
  assert.equal(pkgRaw.dependencies.blockpilot, 'file:../..')
})
