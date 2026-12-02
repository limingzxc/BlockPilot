/**
 * 删除实例。
 *
 * 这是 core 里唯一不可回滚的操作，所以它只做三件事：确认目标是实例目录、
 * 量出体积、删掉。禁区清单（ADR-0055）规定它不进 MCP、不进 DSH——
 * 那里没有「用户盯着看」这一步。
 *
 * 不提供 `--force` 跳过体积统计：统计本身是让用户看清「这有 1.2 GB」的唯一机会。
 */
import { readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { resolveInstanceDir } from './dir.js'

export interface InstanceFootprint {
  readonly dir: string
  readonly files: number
  readonly bytes: number
}

function walk(dir: string, acc: { files: number; bytes: number }): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(path, acc)
      continue
    }
    acc.files += 1
    try {
      acc.bytes += statSync(path).size
    } catch {
      // 读不到大小不算失败：删除不需要它
    }
  }
}

/** 量一遍实例目录。删之前要能告诉用户「这有 1.2 GB」。 */
export function measureInstance(dir: string): InstanceFootprint {
  const acc = { files: 0, bytes: 0 }
  walk(dir, acc)
  return { dir, files: acc.files, bytes: acc.bytes }
}

/**
 * 删掉一个实例。
 *
 * 路径守卫在 `instance/dir.ts`：`delete` 与 `clone` 共用同一套判断，
 * 免得一处松一处紧。
 */
/** 只量不删。命令在拿到 `--yes` 之前用它告诉用户「这有 1.2 GB」。 */
export function previewInstance(root: string, id: string): InstanceFootprint {
  return measureInstance(resolveInstanceDir(root, id))
}

/** 删掉实例目录。体积在删之前量好，删完就没得量了。 */
export function deleteInstance(root: string, id: string): InstanceFootprint {
  const footprint = previewInstance(root, id)
  rmSync(footprint.dir, { recursive: true })
  return footprint
}
