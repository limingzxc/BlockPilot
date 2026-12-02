/**
 * `mods/` 目录的唯一解释器：什么算模组、什么算已禁用、启停怎么写回磁盘。
 *
 * 为什么需要一个 module 而不是各处 `endsWith('.disabled')`：启停是四个消费点的共同前提——
 * `verify` 不能把禁用文件报成 missing，`preflight` 不能把禁用的模组算进依赖闭包，
 * `diag` 不能把崩溃归因到已禁用的模组，`update` 不能去更新它。
 * 四份判断迟早漂移，所以入口只有一个（ADR-0041 修订）。
 *
 * 禁用 = 改名加后缀，磁盘是唯一事实源；lock 不记录禁用集合。
 */
import { existsSync, readdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { BlockPilotError } from '../errors.js'
import { safeJoin } from '../safe-path.js'

/** 禁用后缀。与 HMCL / Prism 一致，用户手工改名也认。 */
export const DISABLED_SUFFIX = '.disabled'

export interface ModsDirScan {
  /** 找不到 mods/ 时为 null（实例可能还没建，或是纯原版） */
  readonly dir: string | null
  /** 启用的 jar 文件名，不含路径 */
  readonly enabled: readonly string[]
  /** 已禁用的 jar 文件名，**不带** `.disabled` 后缀 */
  readonly disabled: readonly string[]
}

/**
 * 支持 MultiMC / Prism 实例目录、裸 .minecraft、以及任何带 mods/ 的目录。
 *
 * `scanInstanceDir` 与 `list` 共用这一处，免得「哪些目录算 mods」有两份答案。
 */
export function findModsDir(gameDir: string): string | null {
  for (const candidate of [join(gameDir, 'mods'), join(gameDir, '.minecraft', 'mods')]) {
    if (existsSync(candidate) && statSync(candidate).isDirectory()) return candidate
  }
  return null
}

export function isDisabled(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(DISABLED_SUFFIX)
}

/** `sodium.jar.disabled` → `sodium.jar`；已启用的名字原样返回。 */
export function enabledNameOf(fileName: string): string {
  return isDisabled(fileName) ? fileName.slice(0, -DISABLED_SUFFIX.length) : fileName
}

/**
 * 扫一遍 mods 目录，按启用状态分组。
 *
 * 只看文件名，不读 jar：调用方要元数据时走 `scanInstanceDir`（那要解压，635ms/46 模组）。
 */
export function scanModsDir(gameDir: string): ModsDirScan {
  const dir = findModsDir(gameDir)
  if (dir === null) return { dir: null, enabled: [], disabled: [] }

  const enabled: string[] = []
  const disabled: string[] = []
  for (const name of readdirSync(dir).sort()) {
    if (!name.toLowerCase().endsWith('.jar') && !isDisabled(name)) continue
    if (!statSync(join(dir, name)).isFile()) continue
    if (isDisabled(name)) disabled.push(enabledNameOf(name))
    else enabled.push(name)
  }
  return { dir, enabled, disabled }
}

/**
 * 实例名只允许单层文件名，与 `--instance` 的约束同源：
 * 一个来自用户输入的字符串不该能把文件写到 mods/ 外面去。
 */
function assertModName(name: string): void {
  if (name === '') throw new BlockPilotError('BAD_MOD_NAME', '模组名不能为空')
  if (name === '.' || name === '..')
    throw new BlockPilotError('BAD_MOD_NAME', `模组名不能是 ${name}`)
  if (/[\\/]/.test(name)) {
    throw new BlockPilotError('BAD_MOD_NAME', `模组名不能包含路径分隔符：${name}`)
  }
}

/**
 * 输入可以是 `sodium.jar`、`sodium.jar.disabled`、或省掉后缀的 `sodium`。
 *
 * 只认文件名，**不认 modId**：`sodium` 这个 modId 对应的文件通常叫
 * `sodium-fabric-0.5.11.jar`，从 modId 反推文件名要解每个 jar，还可能撞重名
 * （ADR-0004：两套身份不能互相推导）。要按 modId 找，先 `mods` 列表看一眼。
 */
export function normalizeModName(input: string): string {
  const name = enabledNameOf(input.trim())
  assertModName(name)
  return name.toLowerCase().endsWith('.jar') ? name : `${name}.jar`
}

export interface ModToggleResult {
  /** 归一化后的文件名，带 `.jar` */
  readonly file: string
  readonly enabled: boolean
  /** false = 本来就是这个状态，没动磁盘 */
  readonly changed: boolean
  readonly path: string
}

/**
 * 启用 / 禁用单个模组。幂等：已经是目标状态时 `changed: false`，不抛错。
 *
 * 找不到文件才抛 `MOD_NOT_FOUND`——静默成功会让「我明明禁用了」变成一次假操作。
 */
export function setModEnabled(gameDir: string, input: string, enabled: boolean): ModToggleResult {
  const file = normalizeModName(input)
  const dir = findModsDir(gameDir)
  if (dir === null) {
    throw new BlockPilotError('MODS_DIR_NOT_FOUND', `实例没有 mods 目录：${gameDir}`)
  }

  const active = join(dir, file)
  const inactive = `${active}${DISABLED_SUFFIX}`
  const from = enabled ? inactive : active
  const to = enabled ? active : inactive

  if (!existsSync(from)) {
    if (existsSync(to)) return { file, enabled, changed: false, path: to }
    throw new BlockPilotError('MOD_NOT_FOUND', `mods/ 里没有 ${file}`)
  }
  renameSync(from, to)
  return { file, enabled, changed: true, path: to }
}

/** 批量启停。任一失败即中止，已改动的保留——调用方能从结果里看到改到第几个。 */
export function setModsEnabled(
  gameDir: string,
  inputs: readonly string[],
  enabled: boolean,
): readonly ModToggleResult[] {
  const out: ModToggleResult[] = []
  for (const input of inputs) out.push(setModEnabled(gameDir, input, enabled))
  return out
}

/**
 * lock 里的相对路径在磁盘上是不是「已被禁用」。
 *
 * `update` 用它跳过已禁用项：否则一次更新会把 `sodium.jar.disabled` 旁边的
 * `sodium.jar` 重新下回来，用户关掉的模组自己又开了。
 */
export function isDisabledAt(gameDir: string, relPath: string): boolean {
  const abs = safeJoin(gameDir, relPath)
  if (abs === null) return false
  return !existsSync(abs) && existsSync(`${abs}${DISABLED_SUFFIX}`)
}
