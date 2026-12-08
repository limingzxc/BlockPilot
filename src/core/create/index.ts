/**
 * 新建一个能跑的实例：装原版 + 装加载器。
 *
 * 和 `deploy` 的区别只有一个：没有整合包。所以它不做「包 → 下载任务 →
 * overrides → 自检 → lock」这一段——那一段才是 deploy 的编排，这里不复用也不复制。
 * 共用的是两个 step 的 Operation（`createVanillaSetup` / `createLoaderInstall`），
 * 它们的错误码与事件码本来就是稳定契约。
 *
 * 刻意不抽 `provision.ts`：deploy 的 step 注入点（`DeployDeps`）是 deploy 自己的
 * 测试接缝，搬到共享模块会把接口面撑大，而这里并没有第二个真实调用方
 * （ADR-0023：每个 seam 都要有真实调用方）。
 */
import { mkdirSync } from 'node:fs'
import { defaultSources } from '../download/mirrors.js'
import type { Mirror } from '../download/types.js'
import { Op } from '../events/index.js'
import type { Operation } from '../events/operation.js'
import { defineOperation } from '../events/operation.js'
import type { LoaderRef } from '../instance.js'
import type { Layout } from '../layout.js'
import { forwardStep } from '../operations/forward.js'
import { createLoaderInstall, loaderNeedsJava } from '../setup/loader.js'
import { createVanillaSetup } from '../setup/vanilla.js'

export interface CreateOptions {
  readonly layout: Layout
  readonly gameVersion: string
  /** `version: 'latest'` 表示交给加载器自己挑兼容版本 */
  readonly loader: LoaderRef
  readonly sources?: readonly Mirror[]
  readonly concurrency?: number
  /** Forge / NeoForge 跑 installer 用 */
  readonly java?: string
  readonly proxy?: string
  /** 元数据与文件走国内镜像 */
  readonly mirror?: boolean
}

export interface CreateResult {
  readonly instanceId: string
  readonly gameVersion: string
  /** 装好的加载器；原版为 null。`version` 是实际装上的版本，不是入参的 `latest` */
  readonly loader: LoaderRef | null
  /** 可以直接喂给 `run` 的版本 id */
  readonly playableVersionId: string
}

export function createInstance(opts: CreateOptions): Operation<CreateResult> {
  return defineOperation<CreateResult>('create', async function* (signal) {
    const sources = opts.sources ?? defaultSources()
    const concurrency = opts.concurrency ?? 4
    const kind = opts.loader.kind

    /**
     * 这个判断必须在原版下载之前：否则一个缺 java 的 Forge 实例会先白下
     * 90 MB，再报「需要 java」。
     */
    if (loaderNeedsJava(kind) && opts.java === undefined) {
      yield Op.failed(
        'NEED_JAVA',
        `${kind} 需要 java 来跑 installer`,
        '传 --java，或先跑一次 java 检测',
      )
      return
    }

    // ---- 1. 原版 ----
    let vanillaOk = false
    const vanillaFailed = yield* forwardStep(
      createVanillaSetup({
        layout: opts.layout,
        versionId: opts.gameVersion,
        sources,
        concurrency,
        ...(opts.mirror === undefined ? {} : { mirror: opts.mirror }),
      }),
      signal,
      (value) => {
        vanillaOk = value.failed.length === 0
      },
    )
    if (vanillaFailed) return
    if (!vanillaOk) {
      yield Op.failed('VANILLA_FAILED', '原版文件没装完')
      return
    }

    // ---- 2. 加载器（vanilla 就到这）----
    let playableVersionId = opts.gameVersion
    let installedLoader: LoaderRef | null = null
    if (kind !== 'vanilla') {
      let loaderVersionId: string | undefined
      let installedVersion: string | undefined
      let loaderFilesOk = false
      const loaderFailed = yield* forwardStep(
        createLoaderInstall({
          kind,
          layout: opts.layout,
          gameVersion: opts.gameVersion,
          ...(opts.loader.version === 'latest' ? {} : { loaderVersion: opts.loader.version }),
          ...(opts.java === undefined ? {} : { java: opts.java }),
          ...(opts.proxy === undefined ? {} : { proxy: opts.proxy }),
          ...(opts.mirror === undefined ? {} : { mirror: opts.mirror }),
          sources,
          concurrency,
        }),
        signal,
        (value) => {
          loaderVersionId = value.versionId
          installedVersion = value.loaderVersion
          loaderFilesOk = value.failed.length === 0
        },
      )
      if (loaderFailed) return
      if (loaderVersionId === undefined || !loaderFilesOk) {
        yield Op.failed('LOADER_FAILED', '加载器没装成')
        return
      }
      playableVersionId = loaderVersionId
      // `latest` 只是入参的占位；结果里报实际装上的版本，别把占位符漏给调用方
      installedLoader = { kind, version: installedVersion ?? opts.loader.version }
    }

    // 空 mods/：`mods` 与 `preflight` 都指望它存在，建出来比让它们各报一次错好
    mkdirSync(opts.layout.mods, { recursive: true })

    yield Op.result({
      instanceId: opts.layout.instanceId,
      gameVersion: opts.gameVersion,
      loader: installedLoader,
      playableVersionId,
    })
    yield Op.done()
  })
}
