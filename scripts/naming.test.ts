/**
 * 命名守卫。
 *
 * 命名基线是 Google TypeScript Style Guide §Naming（camelCase / PascalCase /
 * CONSTANT_CASE、缩写当单词、不用 `_` 前后缀），这里把其中能机械判定的三条钉死：
 * 文件名 kebab-case、声明按 kind 定大小写、缩写不写全大写。其余靠评审。
 *
 * 只扫文件名与声明名，不扫属性名：线上协议字段（`grant_type`、`project_id`、
 * `auth_player_name`）必须保持对端写法，强行转 camelCase 要在边界多写一层映射。
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))

/**
 * 文件命名例外，只减不增。
 * `localDeps.ts` 是唯一 camelCase 遗留；ADR-0048 已按这个路径引用过它，
 * 改名会让那份决策记录指向不存在的位置。
 */
const FILE_EXCEPTIONS: readonly string[] = ['localDeps']

/**
 * 命名空间式常量对象，被当模块用：`Op` 是 README 里的公共 API，`Config` 是 DSH 插件的
 * 配置 schema。改名会破坏调用方。
 */
const NAMESPACE_OBJECTS: readonly string[] = ['Op', 'Config']

const CAMEL = /^[a-z][A-Za-z0-9]*$/
const PASCAL = /^[A-Z][A-Za-z0-9]*$/
const SCREAMING = /^[A-Z][A-Z0-9_]*$/
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ACRONYM_TAIL = /(?:URL|UUID|JSON|HTTP|API|ID|HTML|MCP|JVM|CF)$/

/** `export async function` / `export default class` 都算声明位置；缩进的嵌套声明也算。 */
const DECL =
  /^\s*(?:export\s+(?:default\s+)?)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(function|const|let|var|type|interface|class|enum)\s+([A-Za-z_$][\w$]*)/

function sourceFiles(): string[] {
  const out: string[] = []
  for (const dir of [
    'src',
    'scripts',
    'integrations/dsh-blockpilot/src',
    'integrations/dsh-blockpilot/test',
  ]) {
    const names = readdirSync(resolve(ROOT, dir), { recursive: true, encoding: 'utf8' })
    for (const name of names) {
      if (!/\.(?:ts|mjs)$/.test(name)) continue
      out.push(`${dir}/${name.split(/[\\/]/).join('/')}`)
    }
  }
  return out.sort()
}

function stemOf(file: string): string {
  const base = file.slice(file.lastIndexOf('/') + 1)
  return base.replace(/\.test\.ts$/, '').replace(/\.(?:ts|mjs)$/, '')
}

function ruleFor(kind: string, name: string): string | undefined {
  if (kind === 'function' || kind === 'let' || kind === 'var') {
    return CAMEL.test(name) ? undefined : 'camelCase'
  }
  if (kind === 'const') {
    const ok = CAMEL.test(name) || SCREAMING.test(name) || NAMESPACE_OBJECTS.includes(name)
    return ok ? undefined : 'camelCase 或 SCREAMING_SNAKE'
  }
  if (kind === 'type' || kind === 'interface' || kind === 'class' || kind === 'enum') {
    if (!PASCAL.test(name)) return 'PascalCase'
    if (/^I[A-Z]/.test(name)) return 'PascalCase 且不加 I 前缀'
    return undefined
  }
  return undefined
}

test('文件名是 kebab-case', () => {
  const violations: string[] = []

  for (const file of sourceFiles()) {
    const stem = stemOf(file)
    if (KEBAB.test(stem) || FILE_EXCEPTIONS.includes(stem)) continue
    violations.push(`${file}：文件名应写成 kebab-case`)
  }

  assert.deepEqual(violations, [], '文件名不统一；新增例外要同时说明理由')
})

test('声明名按 kind 使用固定大小写', () => {
  const violations: string[] = []

  for (const file of sourceFiles()) {
    const lines = readFileSync(resolve(ROOT, file), 'utf8').split('\n')
    for (const [index, line] of lines.entries()) {
      const match = DECL.exec(line)
      if (!match) continue

      const kind = match[1] ?? ''
      const name = match[2] ?? ''
      const expected = ruleFor(kind, name)
      if (expected === undefined) continue
      violations.push(`${file}:${index + 1}  ${kind} ${name} 应写成 ${expected}`)
    }
  }

  assert.deepEqual(violations, [], '变量与函数 camelCase、类型 PascalCase、常量表 SCREAMING_SNAKE')
})

test('camelCase 里不出现全大写缩写', () => {
  const violations: string[] = []

  for (const file of sourceFiles()) {
    const lines = readFileSync(resolve(ROOT, file), 'utf8').split('\n')
    for (const [index, line] of lines.entries()) {
      const match = DECL.exec(line)
      if (!match) continue

      const name = match[2] ?? ''
      if (!/^[a-z]/.test(name) || !ACRONYM_TAIL.test(name)) continue
      violations.push(`${file}:${index + 1}  ${name}：缩写当单词写（fooUrl 而不是 fooURL）`)
    }
  }

  assert.deepEqual(violations, [], '缩写一律按单词大小写处理')
})
