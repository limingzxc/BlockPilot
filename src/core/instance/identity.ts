/**
 * Instance identity：实例身份的**唯一**读取入口。
 *
 * 两个来源，按可靠性排序：
 * 1. `<实例>/mmc-pack.json`——Prism/MultiMC 的标记，BlockPilot 自己写的也是它
 *    （ADR-0008）。字段明确，不需要猜。
 * 2. `<实例>/versions/<id>/<id>.json`——官方启动器与 HMCL 的布局。它们不写
 *    `mmc-pack.json`，只留版本 JSON；不认这一层的话，用户从官方启动器迁过来，
 *    第一条 `preflight` 就吃一个 `UNKNOWN_GAME_VERSION`（issue #23）。
 *
 * 此前写入（`marker.ts`）与读取（`scan.ts`）各持一份 Loader↔uid 表与一套解析：
 * 新增一种 Loader 要改两处，漏一处就会让「装完是 Forge，扫描说是 Fabric」。
 * 身份只有一个 authority：格式、uid 表、合并规则都在这。
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { LoaderKind, LoaderRef } from '../instance.js'

export const MARKER_FILE = 'mmc-pack.json'

const LOADER_UID: Readonly<Record<Exclude<LoaderKind, 'vanilla'>, string>> = {
  fabric: 'net.fabricmc.fabric-loader',
  quilt: 'org.quiltmc.quilt-loader',
  forge: 'net.minecraftforge',
  neoforge: 'net.neoforged',
}

/** uid → Loader。表只有一个方向，反查也走它，避免两份映射各写各的。 */
function loaderOfUid(uid: string): Exclude<LoaderKind, 'vanilla'> | undefined {
  for (const [kind, value] of Object.entries(LOADER_UID)) {
    if (value === uid) return kind as Exclude<LoaderKind, 'vanilla'>
  }
  return undefined
}

interface MmcComponent {
  readonly uid?: string
  readonly version?: string
  [key: string]: unknown
}

interface MmcPackFile {
  readonly components?: readonly MmcComponent[]
  [key: string]: unknown
}

/** 从磁盘读到的身份。两个字段都可能缺失：目录可能根本没有标记文件。 */
export interface InstanceIdentity {
  readonly gameVersion?: string
  readonly loader?: LoaderRef
}

/** 版本目录里读出来的身份，比标记多一个版本 id（`launch` / `run` 要它）。 */
export interface VersionDirIdentity extends InstanceIdentity {
  /** 版本目录名，等于版本 JSON 的 `id`。形如 `1.8.9` 或 `1.8.9-forge1.8.9-11.15.1.2318` */
  readonly versionId?: string
}

export interface InstanceIdentityInput {
  readonly gameVersion: string
  /** 不传就只写 MC 版本（原版），已有的加载器组件保持不动 */
  readonly loader?: LoaderRef
}

/**
 * 读 `mmc-pack.json`。文件不存在或坏掉都返回空身份：
 * 标记只是加速与校验用的，读不出来不该让安装/预检失败。
 */
export function readInstanceIdentity(gameDir: string): InstanceIdentity {
  const marked = readMarkerIdentity(gameDir)
  if (marked.gameVersion !== undefined) return marked

  /**
   * 标记不在（官方启动器 / HMCL）或标记里没有 `net.minecraft` 组件：
   * 退回版本目录。这一层只读 JSON，不解 jar——`instance/list.ts` 也走这里，
   * 多读几个 58 KB 的 JSON 比解一个 jar 便宜得多。
   */
  const detected = detectVersionIdentity(gameDir)
  const loader = marked.loader ?? detected.loader
  return {
    ...(detected.gameVersion === undefined ? {} : { gameVersion: detected.gameVersion }),
    ...(loader === undefined ? {} : { loader }),
  }
}

function readMarkerIdentity(gameDir: string): InstanceIdentity {
  const path = join(gameDir, MARKER_FILE)
  if (!existsSync(path)) return {}

  const parsed = readJson(path)
  if (parsed === undefined) return {}

  const components = (parsed as MmcPackFile).components ?? []
  const mc = components.find((c) => c.uid === 'net.minecraft')
  const loaderComp = components.find((c) => c.uid !== undefined && loaderOfUid(c.uid) !== undefined)
  const kind = loaderComp?.uid === undefined ? undefined : loaderOfUid(loaderComp.uid)

  return {
    ...(mc?.version === undefined ? {} : { gameVersion: mc.version }),
    ...(kind === undefined ? {} : { loader: { kind, version: loaderComp?.version ?? 'unknown' } }),
  }
}

/** 加载器在 maven 坐标里的 group:artifact 前缀，长的放前面（`fmlloader` 先于 `forge`）。 */
const LOADER_COORD: readonly (readonly [string, Exclude<LoaderKind, 'vanilla'>])[] = [
  ['net.fabricmc:fabric-loader', 'fabric'],
  ['org.quiltmc:quilt-loader', 'quilt'],
  ['net.neoforged:neoforge', 'neoforge'],
  ['net.minecraftforge:fmlloader', 'forge'],
  ['net.minecraftforge:forge', 'forge'],
]

/** 版本目录名里的加载器线索，给没在 libraries 里声明加载器的 JSON 兜底。 */
const LOADER_ID_HINT: readonly (readonly [RegExp, Exclude<LoaderKind, 'vanilla'>])[] = [
  [/-neoforge/i, 'neoforge'],
  [/-forge/i, 'forge'],
  [/-fabric/i, 'fabric'],
  [/-quilt/i, 'quilt'],
]

interface VersionJsonLite {
  readonly id?: string
  readonly inheritsFrom?: string
  readonly libraries?: readonly { readonly name?: string }[]
}

/**
 * 从版本 JSON 里认出加载器与它的版本。
 *
 * 认 `libraries` 里的 maven 坐标：官方启动器与 HMCL 都会把加载器列在里面，
 * 坐标比目录名可靠——目录名可以随便改，`net.minecraftforge:forge:11.15.1.2318`
 * 不能。
 */
function loaderFromVersionJson(json: VersionJsonLite, versionId: string): LoaderRef | undefined {
  for (const lib of json.libraries ?? []) {
    const name = lib.name
    if (name === undefined) continue
    for (const [coord, kind] of LOADER_COORD) {
      if (!name.startsWith(`${coord}:`)) continue
      const version = name.split(':')[2]
      if (version !== undefined && version !== '') return { kind, version }
    }
  }
  const haystack = `${json.id ?? ''} ${versionId}`
  for (const [pattern, kind] of LOADER_ID_HINT) {
    if (pattern.test(haystack)) return { kind, version: 'unknown' }
  }
  return undefined
}

/**
 * 扫 `versions/<id>/<id>.json` 推出身份。
 *
 * 布局兼容两种：目标是 `.minecraft` 本身（`<dir>/versions`），或目标是它的
 * 父目录（`<dir>/.minecraft/versions`）——用户两条路径都可能直接丢给 preflight。
 *
 * 有多个版本时怎么选：**先看有没有加载器，再比 JSON 的修改时间**。理由是这类
 * 目录里真正会被玩的是带加载器的那个版本，原版那份通常只是它的 `inheritsFrom`。
 * 结果不确定时也不猜加载器版本：拿不到就写 `unknown`，让下游按「不知道」处理。
 */
export function detectVersionIdentity(gameDir: string): VersionDirIdentity {
  const versionsDirs = [join(gameDir, 'versions'), join(gameDir, '.minecraft', 'versions')]

  let best:
    | (VersionDirIdentity & { readonly mtimeMs: number; readonly hasLoader: boolean })
    | undefined
  for (const versionsDir of versionsDirs) {
    for (const entry of listVersionJson(versionsDir)) {
      const json = readJson(entry.path) as VersionJsonLite | undefined
      if (json === undefined) continue
      const versionId = json.id ?? entry.versionId
      const gameVersion = json.inheritsFrom ?? json.id ?? entry.versionId
      const loader = loaderFromVersionJson(json, versionId)
      const candidate = {
        versionId,
        gameVersion,
        mtimeMs: entry.mtimeMs,
        hasLoader: loader !== undefined,
        ...(loader === undefined ? {} : { loader }),
      }
      if (best === undefined || better(candidate, best)) best = candidate
    }
  }
  if (best === undefined) return {}
  const { mtimeMs: _mtimeMs, hasLoader: _hasLoader, ...identity } = best
  return identity
}

function better(
  a: { readonly hasLoader: boolean; readonly mtimeMs: number },
  b: { readonly hasLoader: boolean; readonly mtimeMs: number },
): boolean {
  if (a.hasLoader !== b.hasLoader) return a.hasLoader
  return a.mtimeMs > b.mtimeMs
}

/** `<versions>/<id>/<id>.json` 的候选。读不出 mtime 的目录直接跳过。 */
function listVersionJson(
  versionsDir: string,
): readonly { readonly versionId: string; readonly path: string; readonly mtimeMs: number }[] {
  if (!existsSync(versionsDir)) return []
  let names: string[]
  try {
    names = readdirSync(versionsDir)
  } catch {
    return []
  }
  const out: { versionId: string; path: string; mtimeMs: number }[] = []
  for (const versionId of names) {
    const path = join(versionsDir, versionId, `${versionId}.json`)
    try {
      if (!statSync(path).isFile()) continue
      out.push({ versionId, path, mtimeMs: statSync(path).mtimeMs })
    } catch {
      // 没有版本 JSON 的目录（只有 jar、或还在下载）不算候选
    }
  }
  return out
}

/** 读 JSON；不存在、坏掉、不是对象都返回 undefined。 */
function readJson(path: string): unknown {
  if (!existsSync(path)) return undefined
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    return parsed
  } catch {
    return undefined
  }
}

/**
 * 写 `mmc-pack.json`，与已有内容合并。
 *
 * 合并而不是覆盖：先 `setup` 再 `fabric` 是两个命令，第二次不该把第一次写的
 * MC 版本抹掉；反过来，`setup` 重跑也不该把已经装好的加载器信息抹掉。
 */
export function writeInstanceIdentity(gameDir: string, identity: InstanceIdentityInput): string {
  const path = join(gameDir, MARKER_FILE)
  const existing = readPackFile(path)
  const components: MmcComponent[] = [...(existing.components ?? [])]

  const upsert = (uid: string, version: string): void => {
    const i = components.findIndex((c) => c.uid === uid)
    if (i === -1) components.push({ uid, version })
    else components[i] = { ...components[i], uid, version }
  }

  upsert('net.minecraft', identity.gameVersion)
  if (identity.loader !== undefined && identity.loader.kind !== 'vanilla') {
    const keep = LOADER_UID[identity.loader.kind]
    /**
     * 换加载器时旧组件必须移除。
     *
     * `scanInstanceDir` 取第一个命中的加载器组件；残留的 Fabric 组件会让
     * Forge 实例继续被判成 Fabric，新包的模组全被判成 LOADER_MISMATCH 而跳过检查。
     */
    for (let i = components.length - 1; i >= 0; i -= 1) {
      const uid = components[i]?.uid
      if (uid !== undefined && uid !== keep && Object.values(LOADER_UID).includes(uid)) {
        components.splice(i, 1)
      }
    }
    upsert(keep, identity.loader.version)
  }

  const next: MmcPackFile = { ...existing, formatVersion: 1, components }
  mkdirSync(gameDir, { recursive: true })
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return path
}

/** 写之前读原始文件：合并要保留 Prism 自己写的顶层字段。 */
function readPackFile(path: string): MmcPackFile {
  if (!existsSync(path)) return {}
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as MmcPackFile
  } catch {
    // 坏文件当作不存在：标记只是加速与校验用的，读不出来不该让安装失败
    return {}
  }
}
