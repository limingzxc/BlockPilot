/**
 * 实例列表：`<root>/instances/` 里有什么、各是什么版本、装了多少模组。
 *
 * 刻意不复用 `scanInstanceDir`：那个要解每个 jar 读元数据（635ms / 46 模组），
 * 列表只需要「有几个模组」，读目录就够。要元数据的调用方走 `scanInstanceDir`。
 *
 * 只读、离线、不联网——列表的用途是「我现在有哪些实例」，不是「它们能不能跑」。
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import type { LoaderRef } from '../instance.js'
import { readInstanceIdentity } from './identity.js'
import { readLock } from './lock.js'
import { scanModsDir } from './mods.js'

/**
 * `null` = 没有 lock（不是 deploy 装出来的，或手工搭的）。
 * `corrupt` 不抛错：一个实例的坏 lock 不该让整张列表失败。
 */
export type LockState = 'complete' | 'incomplete' | 'corrupt' | null

export interface InstanceSummary {
  /** 目录名，也就是 `--instance` 的值 */
  readonly id: string
  readonly dir: string
  /** 没有 `mmc-pack.json` 时为 `unknown` */
  readonly gameVersion: string
  readonly loader: LoaderRef
  readonly enabledMods: number
  readonly disabledMods: number
  readonly lock: LockState
  /** 实例目录的 mtime（ms）。用来看「哪个最近动过」 */
  readonly updatedAt: number
}

export function instancesDir(root: string): string {
  return join(root, 'instances')
}

function lockStateOf(dir: string): LockState {
  try {
    const lock = readLock(dir)
    if (lock === null) return null
    return lock.complete ? 'complete' : 'incomplete'
  } catch {
    // 坏 lock 是一种状态，不是一个错误：列表要能列出「这个实例的清单坏了」
    return 'corrupt'
  }
}

function summarize(dir: string, id: string): InstanceSummary {
  const identity = readInstanceIdentity(dir)
  const mods = scanModsDir(dir)
  let updatedAt = 0
  try {
    updatedAt = statSync(dir).mtimeMs
  } catch {
    updatedAt = 0
  }
  return {
    id,
    dir,
    gameVersion: identity.gameVersion ?? 'unknown',
    loader: identity.loader ?? { kind: 'vanilla', version: 'unknown' },
    enabledMods: mods.enabled.length,
    disabledMods: mods.disabled.length,
    lock: lockStateOf(dir),
    updatedAt,
  }
}

/** 按实例名排序，保证同样的目录两次列出顺序一致（测试与 diff 都靠这个）。 */
export function listInstances(root: string): readonly InstanceSummary[] {
  const base = instancesDir(root)
  let names: string[]
  try {
    names = readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  } catch {
    // 根目录还没建过：不是错误，就是「一个实例都没有」
    return []
  }

  const out: InstanceSummary[] = []
  for (const name of names) {
    const dir = join(base, name)
    try {
      if (!statSync(dir).isDirectory()) continue
    } catch {
      continue
    }
    out.push(summarize(dir, name))
  }
  return out
}
