import type { Hash } from 'node:crypto'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import {
  closeSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { basename, dirname } from 'node:path'
import { errMessage } from '../errors.js'
import { NetworkError } from '../http.js'
import { USER_AGENT } from '../user-agent.js'
import type { DownloadOutcome, DownloadTask, Mirror, SourceAttempt } from './types.js'

type Algo = 'sha1' | 'sha256' | 'sha512'

/**
 * 下载层的信任边界。
 *
 * 文件名与 URL 来自第三方（mrpack 清单、CF 镜像、Modrinth API），不能直接信。
 * 这里集中收口，避免「CF 做了清洗、deploy <slug> 又漏了」这类逐调用方遗漏。
 * 本地回环允许 http，供 E2E 的本地 HTTP 服务使用。
 */
const ALLOWED_DOWNLOAD_HOSTS: ReadonlySet<string> = new Set([
  'cdn.modrinth.com',
  'cdn-raw.modrinth.com',
  'github.com',
  'www.github.com',
  'objects.githubusercontent.com',
  // GitHub Release 资产的 302 落点（Adoptium 的 Java 包）
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
  'gitlab.com',
  'piston-data.mojang.com',
  'launcher.mojang.com',
  'launchermeta.mojang.com',
  'piston-meta.mojang.com',
  'resources.download.minecraft.net',
  'libraries.minecraft.net',
  'files.minecraftforge.net',
  'maven.minecraftforge.net',
  'maven.fabricmc.net',
  'meta.fabricmc.net',
  'maven.legacyfabric.net',
  'maven.quiltmc.org',
  'maven.neoforged.net',
  'neoforged.forgecdn.net',
  'edge.forgecdn.net',
  'mediafilez.forgecdn.net',
  'mod.mcimirror.top',
  'bmclapi2.bangbang93.com',
  'mirrors.tuna.tsinghua.edu.cn',
  // 部分加载器 profile 的库直接引用 Maven Central / Google Maven
  'repo1.maven.org',
  'repo.maven.apache.org',
  'maven.google.com',
])

function isLoopback(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]'
}

/** `--allow-host` 的写法与 mrpack 清单一致：精确域名，或 `.suffix` 后缀。 */
function matchesExtraHost(host: string, extraHosts: readonly string[]): boolean {
  for (const raw of extraHosts) {
    const rule = raw.trim().toLowerCase()
    if (rule === '') continue
    if (rule.startsWith('.')) {
      if (host.endsWith(rule)) return true
    } else if (host === rule) {
      return true
    }
  }
  return false
}

function isAllowedHost(hostname: string, extraHosts: readonly string[]): boolean {
  const host = hostname.toLowerCase()
  return (
    ALLOWED_DOWNLOAD_HOSTS.has(host) ||
    host.endsWith('.forgecdn.net') ||
    host.endsWith('.minecraft.net') ||
    host.endsWith('.mojang.com') ||
    host.endsWith('.fabricmc.net') ||
    isLoopback(host) ||
    matchesExtraHost(host, extraHosts)
  )
}

/**
 * 校验下载 URL：只允许 https（本地回环例外），且域名在白名单内。
 *
 * `extraHosts` 只来自用户显式写的 `--allow-host`；第三方清单里的地址不享受这条豁免。
 */
export function assertSafeDownloadUrl(raw: string, extraHosts: readonly string[] = []): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`下载地址不是合法 URL：${raw}`)
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url.hostname))) {
    throw new Error(`拒绝下载：只允许 https，收到 ${url.protocol}//${url.hostname}`)
  }
  if (!isAllowedHost(url.hostname, extraHosts)) {
    throw new Error(`拒绝下载：域名不在白名单：${url.hostname}`)
  }
  return url
}

/** 会被当作重定向处理的响应码。 */
const REDIRECT_STATUS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308])

/**
 * 重定向链最多跟几跳。
 *
 * 真实链路最多两三跳（github.com → release-assets.githubusercontent.com，
 * forgecdn → mediafilez），留出余量；再多基本是配置错误或循环。
 */
const MAX_REDIRECTS = 5

/**
 * 校验一跳重定向的目标。
 *
 * 只用 `redirect: 'follow'` 时，白名单校验只发生在第一跳：任何能控制响应的
 * 一方（镜像、被篡改的 CDN、合法域名上的开放跳转）都能把下载引到内网地址，
 * 形成 SSRF。所以每一跳都回来问同一个白名单函数。
 *
 * 本机地址只允许由本机地址跳过去：E2E 的本地 HTTP 服务与本机镜像需要它，
 * 而公网 URL 把下载引向 127.0.0.1 / 169.254.169.254 没有正当用途。
 */
export function resolveRedirectTarget(
  from: URL,
  location: string,
  extraHosts: readonly string[] = [],
): URL {
  let next: URL
  try {
    // Location 允许相对地址，按当前跳的 URL 解析
    next = new URL(location, from)
  } catch {
    throw new Error(`重定向地址不是合法 URL：${location}`)
  }
  try {
    assertSafeDownloadUrl(next.href, extraHosts)
  } catch (err) {
    throw new Error(`重定向被拒绝：${errMessage(err)}`)
  }
  if (isLoopback(next.hostname) && !isLoopback(from.hostname)) {
    throw new Error(`拒绝重定向到本机地址：${next.host}`)
  }
  return next
}

/**
 * 手动跟随重定向，每一跳都过白名单。
 *
 * 不用 `redirect: 'follow'`：undici 会自动跟最多 20 跳，且跟随过程中不再
 * 校验域名与协议（issue #21）。
 */
async function fetchFollowingRedirects(
  url: string,
  extraHosts: readonly string[],
  signal: AbortSignal,
  headers: Readonly<Record<string, string>> = {},
): Promise<Response> {
  let current = new URL(url)
  const seen = new Set([current.href])

  for (let hop = 0; ; hop += 1) {
    const res = await fetch(current, {
      signal,
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT, ...headers },
    })
    if (!REDIRECT_STATUS.has(res.status)) return res

    const location = res.headers.get('location')
    // 丢掉重定向响应体，否则这条连接不会释放
    await res.body?.cancel()
    if (location === null) throw new Error(`HTTP ${res.status} 缺少 Location 头`)
    if (hop >= MAX_REDIRECTS) throw new Error(`重定向超过 ${MAX_REDIRECTS} 跳，已中止`)

    const next = resolveRedirectTarget(current, location, extraHosts)
    if (seen.has(next.href)) throw new Error(`重定向循环：${next.href}`)
    seen.add(next.href)
    current = next
  }
}

/** 文件名只取最后一段，防止 `../../x` 借下载任务写出目标目录。 */
export function assertSafeFileName(fileName: string): string {
  const name = basename(fileName)
  if (name === '' || name === '.' || name === '..' || name !== fileName) {
    throw new Error(`拒绝下载：文件名不安全：${fileName}`)
  }
  return name
}

function pickAlgo(hashes: Readonly<Record<string, string>>): Algo | null {
  // 优先强哈希：sha512 > sha256 > sha1
  if (typeof hashes.sha512 === 'string') return 'sha512'
  if (typeof hashes.sha256 === 'string') return 'sha256'
  if (typeof hashes.sha1 === 'string') return 'sha1'
  return null
}

async function hashFile(path: string, algo: Algo): Promise<string> {
  const hash = createHash(algo)
  const stream = createReadStream(path)
  for await (const chunk of stream) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

/** 已存在且哈希匹配才算通过。没有哈希的文件不做校验，但要显式声明。 */
export async function verifyExisting(
  task: DownloadTask,
): Promise<{ ok: boolean; reason?: 'missing' | 'no-hash' | 'mismatch' }> {
  if (!existsSync(task.destPath)) return { ok: false, reason: 'missing' }
  const algo = pickAlgo(task.hashes)
  if (algo === null) return { ok: false, reason: 'no-hash' }
  const actual = await hashFile(task.destPath, algo)
  return actual === task.hashes[algo] ? { ok: true } : { ok: false, reason: 'mismatch' }
}

/**
 * 多久没收到任何字节就判定为卡住。
 *
 * JSON 请求有 20 s 超时（http.ts），文件下载却一直没有——一个半死不活的
 * TCP 连接会让 `deploy` 停在 "23/51" 上不动，既不报错也不结束，用户只能
 * 看着屏幕猜是不是自己网坏了。这里按「空闲」计时，不设总时长：
 * 大文件可以慢慢下，但连续 30 s 一个字节都没有就换下一个源。
 */
const IDLE_TIMEOUT_MS = 30_000

/** 把已存在的片段喂进哈希，返回喂了多少字节。断点续传时用它接上进度。 */
async function seedHash(hash: Hash, path: string): Promise<number> {
  let bytes = 0
  for await (const chunk of createReadStream(path)) {
    const buf = chunk as Buffer
    hash.update(buf)
    bytes += buf.byteLength
  }
  return bytes
}

async function fetchToFile(
  url: string,
  partPath: string,
  algo: Algo,
  signal: AbortSignal,
  extraHosts: readonly string[],
  idleTimeoutMs: number = IDLE_TIMEOUT_MS,
  /** 磁盘上已有多少字节；> 0 时发 Range 请求 */
  resumeFrom = 0,
): Promise<{ bytes: number; digest: string; finalUrl: string; resumed: boolean }> {
  const controller = new AbortController()
  const onAbort = (): void => controller.abort()
  signal.addEventListener('abort', onAbort, { once: true })

  let idleTimer: NodeJS.Timeout | undefined
  let stalled = false
  /**
   * 写盘错误必须有人接住。
   *
   * 以前只在 `once(out, 'drain'/'finish')` 的等待窗口里才有 error 监听：
   * 磁盘写满或杀软锁住 .part 时，错误常发生在等下一个网络块的间隙，
   * 没有 listener 就变成 uncaughtException，整个进程带堆栈崩掉。
   */
  let writeError: Error | undefined
  const arm = (): void => {
    if (idleTimer !== undefined) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      stalled = true
      controller.abort()
    }, idleTimeoutMs)
  }

  try {
    arm()
    const rangeHeader =
      resumeFrom > 0 ? { Range: `bytes=${String(resumeFrom)}-` } : ({} as Record<string, string>)
    const res = await fetchFollowingRedirects(url, extraHosts, controller.signal, rangeHeader)
    /**
     * 206 = 服务端接受了 Range，接着写；200 = 忽略了 Range，只能从头来。
     * 416 = 本地片段不小于远端文件：片段是坏的（或文件在服务端变小了），
     * 抛错让上层删掉片段重下，别把它当成功。
     */
    if (res.status === 416) throw new BadPart('断点续传范围无效：本地片段不小于远端文件')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    if (res.body === null) throw new Error('empty response body')

    const append = resumeFrom > 0 && res.status === 206
    const hash = createHash(algo)
    let bytes = 0
    if (append) {
      try {
        bytes = await seedHash(hash, partPath)
      } catch {
        // 片段在请求期间被删了：退回整份下载，不能带着空哈希往下写
        throw new Error('本地片段读不了，放弃续传')
      }
    }

    const out = createWriteStream(partPath, append ? { flags: 'a' } : {})
    out.on('error', (err) => {
      writeError ??= err
      controller.abort()
    })
    try {
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        arm()
        if (writeError !== undefined) throw writeError
        hash.update(chunk)
        bytes += chunk.byteLength
        if (!out.write(chunk)) await once(out, 'drain')
      }
      out.end()
      await once(out, 'finish')
      if (writeError !== undefined) throw writeError
    } finally {
      if (!out.closed) out.destroy()
    }
    return { bytes, digest: hash.digest('hex'), finalUrl: res.url, resumed: append }
  } catch (err) {
    if (writeError !== undefined) throw writeError
    if (stalled) {
      throw new Error(`超过 ${Math.round(idleTimeoutMs / 1000)} 秒没有收到数据，已中止`)
    }
    throw err
  } finally {
    if (idleTimer !== undefined) clearTimeout(idleTimer)
    signal.removeEventListener('abort', onAbort)
  }
}

/** 拿到的字节是错的：片段必须丢掉，不能拿去续传。 */
class HashMismatch extends Error {}

/** 本地片段与远端对不上（416）：同样是坏片段。 */
class BadPart extends Error {}

/** 片段锁：10 分钟没动过就认为上一个进程已经不在了。 */
const STALE_LOCK_MS = 10 * 60_000

interface PartHandle {
  readonly path: string
  /** false = 别的进程正在下同一个文件，用私有片段，不续传也不共享 */
  readonly resumable: boolean
  release(): void
}

/**
 * 取一个可写的片段路径。
 *
 * 固定 `.part` 才能跨进程续传；但两个 BlockPilot 同时下同一个文件会互相覆盖，
 * 所以用一把 `wx` 锁仲裁：拿到锁的用固定名（可续传），拿不到的退回进程私有名。
 * 锁文件本身会过期——进程被强杀时没人删它，10 分钟后视为失效。
 */
function acquirePart(destPath: string): PartHandle {
  const stable = `${destPath}.part`
  const lockPath = `${destPath}.part.lock`

  const tryLock = (): boolean => {
    try {
      closeSync(openSync(lockPath, 'wx'))
      return true
    } catch {
      return false
    }
  }

  let locked = tryLock()
  if (!locked && existsSync(lockPath)) {
    try {
      if (Date.now() - statSync(lockPath).mtimeMs > STALE_LOCK_MS) {
        unlinkSync(lockPath)
        locked = tryLock()
      }
    } catch {
      // 另一个进程刚好释放了锁：这次就拿不到，退回私有片段
    }
  }

  if (!locked) {
    return { path: `${destPath}.${process.pid}.part`, resumable: false, release: () => {} }
  }
  return {
    path: stable,
    resumable: true,
    release: () => {
      try {
        unlinkSync(lockPath)
      } catch {
        // 已经没了
      }
    },
  }
}

/**
 * 下载单个文件。
 *
 * 顺序：缓存命中 → 逐个源尝试。每个源下载后都要校验哈希，
 * **校验失败等同于下载失败**——镜像活着不代表内容正确（ADR-0005）。
 */
export async function downloadOne(
  task: DownloadTask,
  sources: readonly Mirror[],
  signal: AbortSignal,
  /** 测试注入：把空闲超时调短，不用等 30 秒 */
  opts: { readonly idleTimeoutMs?: number } = {},
): Promise<DownloadOutcome> {
  assertSafeFileName(task.fileName)
  assertSafeDownloadUrl(task.url, task.allowHosts ?? [])

  const cached = await verifyExisting(task)
  if (cached.ok) {
    return {
      fileName: task.fileName,
      bytes: statSync(task.destPath).size,
      source: 'cache',
      skipped: true,
      attempts: [],
    }
  }

  const algo = pickAlgo(task.hashes)
  if (algo === null) {
    throw new Error('拒绝下载：任务没有 sha1/sha512，无法验证来源')
  }
  const expected = task.hashes[algo] as string

  mkdirSync(dirname(task.destPath), { recursive: true })
  const part = acquirePart(task.destPath)
  const partPath = part.path
  const attempts: SourceAttempt[] = []

  /**
   * 上一次留下的片段能不能接着用。
   *
   * 片段已经不小于索引里的体积，说明它要么下满了却没通过哈希（坏片段），
   * 要么远端变小了——两种都不能续，直接丢掉从头来。
   */
  let resumeFrom = 0
  if (part.resumable && existsSync(partPath)) {
    const size = statSync(partPath).size
    resumeFrom = task.expectedSize > 0 && size >= task.expectedSize ? 0 : size
    if (resumeFrom === 0) {
      try {
        unlinkSync(partPath)
      } catch {
        // 删不掉就当作 0 字节重下，写入会覆盖
      }
    }
  }

  try {
    for (const source of sources) {
      if (signal.aborted) throw new Error('aborted')
      const raw = new URL(task.url)
      const target = source.rewrite(raw)
      // null = 这个源不覆盖该 URL。跳过，不计入 attempts，也不算失败。
      if (target === null) continue

      try {
        // 镜像可能把地址改到任意 host；改写结果同样要过白名单
        assertSafeDownloadUrl(target, task.allowHosts ?? [])
        const { bytes, digest, finalUrl, resumed } = await fetchToFile(
          target,
          partPath,
          algo,
          signal,
          task.allowHosts ?? [],
          opts.idleTimeoutMs,
          resumeFrom,
        )
        // **哈希是唯一裁判**（ADR-0005）。`expectedSize` 只是索引里的元数据，
        // 和 CDN 上的真实字节数本来就可能不一致：Modrinth 上确有 fileSize 差
        // 1 字节、sha1 完全相同的文件（Better MC 的 balm / geckolib 等 14 个）。
        // 以前先比 size 再比哈希，合法文件直接判死，热门整合包装不上。
        /**
         * 镜像会看 UA，也可能用 HTTP 200 返回错误页。
         *
         * 实测 MCIM 在服务不可用时返回 `200 OK` + 一张 2231 字节的
         * "Service Temporarily Unavailable" HTML。状态码完全不可信——
         * 这就是为什么每个文件都必须过哈希，而不是看 res.ok 就落盘。
         */
        if (digest !== expected) {
          const sizeNote =
            task.expectedSize > 0 && bytes !== task.expectedSize
              ? `，体积 ${bytes} 与索引 ${task.expectedSize} 也不符`
              : ''
          throw new HashMismatch(
            `hash mismatch (${algo} ${digest.slice(0, 8)}… != ${expected.slice(0, 8)}…)${sizeNote}，可能拿到了错误页`,
          )
        }
        const sizeMismatch = task.expectedSize > 0 && bytes !== task.expectedSize
        renameSync(partPath, task.destPath)
        attempts.push({ source: source.name, ok: true })
        return {
          fileName: task.fileName,
          bytes,
          source: source.name,
          credit: source.credit,
          finalUrl,
          skipped: false,
          ...(sizeMismatch ? { sizeMismatch: true } : {}),
          ...(resumed ? { resumed: true } : {}),
          attempts,
        }
      } catch (err) {
        const message = errMessage(err)
        attempts.push({ source: source.name, ok: false, error: message })
        /**
         * 哈希不符 = 拿到的字节是错的，片段必须丢；网络中断 = 片段是好的，
         * 留着下次续。以前一律删，等于把断点续传的前提删掉了。
         */
        const badBytes = err instanceof HashMismatch || err instanceof BadPart
        if (badBytes && existsSync(partPath)) {
          try {
            unlinkSync(partPath)
          } catch {
            // 删不掉也没关系：下一轮 resumeFrom 会因为「已下满」被重置为 0
          }
          resumeFrom = 0
          continue
        }
        resumeFrom = existsSync(partPath) ? statSync(partPath).size : 0
      }
    }

    const detail = attempts.map((a) => `${a.source}: ${a.error ?? 'unknown'}`).join('; ')
    // 全源失败是最常见的网络故障，不是「unexpected error」：抛 NetworkError，
    // 让 CLI 走那条带地址与建议的分支（issue #6）。
    // 没有任何源覆盖这个 URL 时 attempts 为空，也要给出可读的原因。
    throw new NetworkError(
      task.url,
      attempts.length === 0 ? '没有可用的下载源覆盖这个地址' : `所有源都失败 — ${detail}`,
    )
  } finally {
    part.release()
  }
}
