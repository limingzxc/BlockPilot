/**
 * 克隆实例。
 *
 * 语义是「复制一份能跑的副本」，不是「按 lock 重装」：用户 clone 的动机通常是
 * 「配置我调好了，想再试一套模组」，按 lock 重装会把 overrides 丢掉，正好
 * 违背动机。lock 里的路径都是相对实例根的，直接复制过去 `verify` 仍然有效。
 *
 * 跳过的是可重建或与这台机器绑定的东西：`saves`（存档是全局体验，不是实例的一部分）、
 * `logs`、`crash-reports`、`natives`（解压产物，换台机器本来就要重来）。
 * 跳过项会原样报给调用方，不静默吞掉。
 *
 * 不做硬链接：同卷能省一半空间，但改一个文件会同时改另一个，
 * 而 `config/` 恰恰是用户会改的。省空间的事留给以后，先保证语义正确。
 */
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { Op } from '../events/index.js'
import type { Operation } from '../events/operation.js'
import { defineOperation } from '../events/operation.js'
import { measureInstance } from './delete.js'
import { assertInstanceFree, resolveInstanceDir } from './dir.js'

/** 默认不复制：可重建，或与这台机器绑定。 */
export const CLONE_SKIP = ['saves', 'logs', 'crash-reports', 'natives'] as const

export interface CloneOptions {
  readonly root: string
  readonly from: string
  readonly to: string
  /** 覆盖默认跳过表 */
  readonly skipDirs?: readonly string[]
}

export interface CloneResult {
  readonly from: string
  readonly to: string
  readonly dir: string
  readonly files: number
  readonly bytes: number
  /** 实际跳过的目录名（顶层） */
  readonly skipped: readonly string[]
}

interface Plan {
  readonly dirs: string[]
  readonly files: { from: string; to: string }[]
  readonly skipped: string[]
}

/**
 * 先把要复制的东西列全，再动手。
 *
 * 复制过程中边算边拷的话，中途失败会留下半份实例，而「半份实例」比没有实例
 * 更难解释——用户会以为拷贝成功了。先列清单，至少知道本来该有多少。
 */
function planCopy(src: string, dest: string, skip: ReadonlySet<string>): Plan {
  const dirs: string[] = []
  const files: { from: string; to: string }[] = []
  const skipped: string[] = []

  const walk = (fromDir: string, toDir: string): void => {
    for (const entry of readdirSync(fromDir, { withFileTypes: true })) {
      const from = join(fromDir, entry.name)
      const to = join(toDir, entry.name)
      if (entry.isDirectory()) {
        if (skip.has(entry.name)) {
          skipped.push(entry.name)
          continue
        }
        dirs.push(to)
        walk(from, to)
        continue
      }
      files.push({ from, to })
    }
  }

  walk(src, dest)
  return { dirs, files, skipped }
}

export function createClone(opts: CloneOptions): Operation<CloneResult> {
  return defineOperation<CloneResult>('clone', async function* (signal) {
    const src = resolveInstanceDir(opts.root, opts.from)
    const dest = assertInstanceFree(opts.root, opts.to)
    const skip = new Set(opts.skipDirs ?? CLONE_SKIP)

    const total = measureInstance(src)
    yield Op.log('info', 'instance.cloning', {
      from: opts.from,
      to: opts.to,
      files: total.files,
      bytes: total.bytes,
    })

    const plan = planCopy(src, dest, skip)
    mkdirSync(dest, { recursive: true })
    for (const dir of plan.dirs) mkdirSync(dir, { recursive: true })

    let files = 0
    let bytes = 0
    for (const item of plan.files) {
      if (signal.aborted) return
      copyFileSync(item.from, item.to)
      files += 1
      try {
        bytes += statSync(item.to).size
      } catch {
        // 大小只用于汇报，读不到不算失败
      }
      if (files % 200 === 0) yield Op.progress('clone', files, plan.files.length, '复制文件')
    }

    yield Op.log('info', 'instance.cloned', {
      dir: dest,
      files,
      bytes,
      skipped: plan.skipped,
    })

    yield Op.result({
      from: opts.from,
      to: opts.to,
      dir: dest,
      files,
      bytes,
      skipped: plan.skipped,
    })
    yield Op.done()
  })
}
