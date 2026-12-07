import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { LaunchEnv } from '../launch-env.js'
import { mavenCoordToPath } from '../version/maven.js'
import type { ArgEntry, Library, VersionJson } from '../version/types.js'
import { rulesAllow } from './env.js'

const SUBST = /\$\{([a-zA-Z0-9_]+)\}/g

export function substitute(input: string, vars: Readonly<Record<string, string>>): string {
  return input.replace(SUBST, (whole, key: string) => vars[key] ?? whole)
}

/** 展开 1.13+ 的 arguments：裸字符串直接留，带 rules 的要先过规则。 */
export function expandArgs(entries: readonly ArgEntry[], env: LaunchEnv): string[] {
  const out: string[] = []
  for (const entry of entries) {
    if (typeof entry === 'string') {
      out.push(entry)
      continue
    }
    if (!rulesAllow(entry.rules, env)) continue
    if (typeof entry.value === 'string') out.push(entry.value)
    else out.push(...entry.value)
  }
  return out
}

/** 1.12 及更早的 minecraftArguments 是空格分隔的一整串。 */
export function splitLegacyArgs(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') return []
  return raw.split(/\s+/).filter((s) => s !== '')
}

/**
 * 库在 libraries 目录下的相对路径。
 *
 * 两种来源：
 * - Mojang：`downloads.artifact.path` 现成的
 * - Fabric 等：只有 `name` + `url`，按 maven 坐标算
 */
export function libraryPath(lib: Library): string | null {
  const artifact = lib.downloads?.artifact
  if (artifact !== undefined) return artifact.path
  if (lib.url !== undefined) return mavenCoordToPath(lib.name)
  return null
}

/**
 * 判断一个 library 是「要进 classpath 的普通 jar」还是「要解压的原生库」。
 *
 * 三种时代三种写法：
 * - 1.12 及更早：`"natives": { "windows": "natives-windows" }` + downloads.classifiers
 * - 1.19+：classifier 直接写在 name 里，如 `org.lwjgl:lwjgl:3.3.1:natives-windows`
 * - 第三方启动器（HMCL 等）写的版本 JSON 会省掉 `natives` 声明，只留 classifiers
 *   或 `*-platform` 坐标。按 maven 坐标拼出来的路径根本不存在，混进 classpath
 *   就是四条「文件缺失」，看起来像环境坏了（issue #24）。
 */
function isNativeLibrary(lib: Library): boolean {
  if (lib.natives !== undefined) return true
  if (/:natives-/.test(lib.name)) return true
  if (lib.downloads?.artifact !== undefined) return false
  // 没有普通 artifact 但有 classifiers：classpath 用不了，只有原生库是这种形状
  if (lib.downloads?.classifiers !== undefined) return true
  // `lwjgl-platform` / `jinput-platform` / `twitch-*-platform`：坐标里就没有普通 jar
  return /-(external-)?platform$/.test(artifactOf(lib.name))
}

function artifactOf(name: string): string {
  return name.split(':')[1] ?? ''
}

function classifierOf(name: string): string | undefined {
  return name.split(':')[3]
}

/**
 * 挑出这个平台上真正需要的 library。
 *
 * 两类被排除：
 * - rules 判定不允许的（比如 macOS 专用的 -XstartOnFirstThread 库）
 * - 原生库：它们不进 classpath，要解压到 natives 目录
 */
export function pickLibraries(
  version: VersionJson,
  env: LaunchEnv,
): { readonly jars: readonly Library[]; readonly natives: readonly Library[] } {
  const jars: Library[] = []
  const natives: Library[] = []
  for (const lib of version.libraries) {
    if (!rulesAllow(lib.rules, env)) continue
    if (isNativeLibrary(lib)) {
      natives.push(lib)
      continue
    }
    if (libraryPath(lib) !== null) jars.push(lib)
  }
  return { jars, natives }
}

/**
 * Forge 1.17+ 用 BootstrapLauncher，自己从 `-DlibraryDirectory` 扫描并组装模块，
 * 还会用 `-DignoreList` 排除掉 client-extra、forge-* 等 jar。
 *
 * 这种版本**不能**把原版 client jar 放进 classpath：它会被当成自动模块
 * `_1._20._1`，和 Forge 的 patched `minecraft` 模块导出同一个包，
 * 启动时报 `ResolutionException: Modules ... export package net.minecraft.obfuscate`。
 */
export function usesOwnClasspath(version: VersionJson): boolean {
  if (version.mainClass.includes('bootstraplauncher')) return true
  const jvm = version.arguments?.jvm ?? []
  return jvm.some((a) => typeof a === 'string' && a.includes('-DignoreList'))
}

/**
 * 库在 classpath 里的绝对路径。
 *
 * OptiFine 的老写法把分类器写成 `installer`：
 * `optifine:OptiFine:1.8.9_HD_U_M6_pre2:installer`。按 maven 约定拼出来是
 * `OptiFine-…-installer.jar`，而真正的 tweaker 在**同目录的无分类器 jar** 里；
 * 放进 classpath 的那个解不出 `optifine.OptiFineForgeTweaker`，启动直接
 * `ClassNotFoundException`（issue #24）。所以 installer 分类器先找无分类器文件。
 */
function classpathEntry(lib: Library, librariesDir: string): string | null {
  const path = libraryPath(lib)
  if (path === null) return null
  const full = join(librariesDir, ...path.split('/'))
  if (classifierOf(lib.name) !== 'installer') return full

  const plain = mavenCoordToPath(lib.name.split(':').slice(0, 3).join(':'))
  if (plain === null) return full
  const plainFull = join(librariesDir, ...plain.split('/'))
  return existsSync(plainFull) ? plainFull : full
}

/** libraries 目录 +（可选的）client jar，按平台分隔符拼成 -cp 的值。 */
export function buildClasspath(
  version: VersionJson,
  env: LaunchEnv,
  librariesDir: string,
  clientJar: string | null,
): { readonly classpath: string; readonly entries: readonly string[] } {
  const { jars } = pickLibraries(version, env)
  const entries = jars
    .map((lib) => classpathEntry(lib, librariesDir))
    .filter((p): p is string => p !== null)
  if (clientJar !== null) entries.push(clientJar)
  return {
    classpath: entries.join(env.os === 'windows' ? ';' : ':'),
    entries,
  }
}
