/**
 * 配置守卫。
 *
 * 两件事：`.editorconfig` 与 `biome.json` 的缩进不能各说各话——否则没装 Biome 插件的
 * 编辑器会把整个文件重排成 tab 或 4 空格，diff 全是噪声，而 `npm run lint` 可能还是绿的；
 * `biome.json` 的 `files.includes` 必须覆盖所有源码——否则新文件悄悄进不了门禁。
 * `scripts/*.mjs` 就这样在门禁外待了很久：`npm run lint` 只报「检查了 N 个文件」，
 * 它不会告诉你少了谁。
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const ROOT_PATH = fileURLToPath(ROOT)

function read(name: string): string {
  return readFileSync(new URL(name, ROOT), 'utf8')
}

/** 极简 .editorconfig 解析：只认 `[section]` 与 `key = value`，够这份文件用。 */
function sections(text: string): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>()
  let current: Map<string, string> | undefined

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#') || line.startsWith(';')) continue

    const header = /^\[(.+)\]$/.exec(line)
    if (header) {
      current = new Map<string, string>()
      out.set(header[1] ?? '', current)
      continue
    }

    const pair = /^([\w.]+)\s*=\s*(.+)$/.exec(line)
    if (pair && current) current.set(pair[1] ?? '', pair[2] ?? '')
  }

  return out
}

interface BiomeConfig {
  formatter: { indentStyle: string; indentWidth: number }
}

function rootSection(): Map<string, string> {
  const root = sections(read('.editorconfig')).get('*')
  assert.ok(root, '.editorconfig 缺少 [*] 段：没有它，未匹配的扩展名会退回编辑器默认值')
  return root
}

test('缩进与 biome.json 一致', () => {
  const biome = JSON.parse(read('biome.json')) as BiomeConfig
  const root = rootSection()

  assert.equal(root.get('indent_style'), biome.formatter.indentStyle)
  assert.equal(root.get('indent_size'), String(biome.formatter.indentWidth))
})

test('行尾与空白策略固定', () => {
  const root = rootSection()

  assert.equal(root.get('charset'), 'utf-8')
  assert.equal(root.get('end_of_line'), 'lf', '.gitattributes 统一为 LF，编辑器不能另存 CRLF')
  assert.equal(root.get('insert_final_newline'), 'true')
  assert.equal(root.get('trim_trailing_whitespace'), 'true')
})

test('Markdown 不裁剪行尾空格', () => {
  const md = sections(read('.editorconfig')).get('*.md')
  assert.ok(md, 'Markdown 段缺失：行尾两个空格是硬换行，裁掉会把两行并成一行')
  assert.equal(md.get('trim_trailing_whitespace'), 'false')
})

const SOURCE_EXT = /\.(?:ts|mjs|js|cjs|cts)$/

/** 构建产物与依赖不归我们管：`lib` 是插件的 tsc 输出，`dist` 是主包的。 */
const SKIP_DIRS = new Set(['node_modules', 'lib', 'dist'])

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (rel: string): void => {
    for (const entry of readdirSync(resolve(ROOT_PATH, rel), { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue
      const next = `${rel}/${entry.name}`
      if (entry.isDirectory()) walk(next)
      else if (SOURCE_EXT.test(entry.name)) out.push(next)
    }
  }
  walk(dir)
  return out
}

/**
 * `**` 跨目录、`*` 不跨目录、`?` 单字符——够覆盖 biome 的 includes 写法。
 * 单遍扫描而不是多次 `replace`：`**` 的展开结果里带 `*`，链式替换会把它再改一遍。
 */
function globToRegExp(glob: string): RegExp {
  let out = ''
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i] ?? ''
    if (ch === '*') {
      if (glob[i + 1] === '*' && glob[i + 2] === '/') {
        out += '(?:.*/)?'
        i += 2
      } else if (glob[i + 1] === '*') {
        out += '.*'
        i += 1
      } else {
        out += '[^/]*'
      }
      continue
    }
    if (ch === '?') {
      out += '[^/]'
      continue
    }
    out += '.+^${}()|[]\\'.includes(ch) ? `\\${ch}` : ch
  }
  return new RegExp(`^${out}$`)
}

test('每个源码文件都在 biome 的覆盖范围内', () => {
  const biome = JSON.parse(read('biome.json')) as { files: { includes: readonly string[] } }
  const patterns = biome.files.includes.map(globToRegExp)
  const missing: string[] = []

  for (const file of ['src', 'scripts', 'integrations'].flatMap(sourceFiles)) {
    if (!patterns.some((pattern) => pattern.test(file))) missing.push(file)
  }

  assert.deepEqual(
    missing,
    [],
    '这些文件不会被 lint / format 检查：加进 biome.json 的 includes，或者删掉',
  )
})
