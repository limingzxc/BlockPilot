import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

import {
  assertSafeDownloadUrl,
  downloadOne,
  resolveRedirectTarget,
  verifyExisting,
} from './downloader.js'
import type { DownloadTask, Mirror } from './types.js'

const BODY = Buffer.from('hello blockpilot — this is a fake mod file')
const SHA1 = createHash('sha1').update(BODY).digest('hex')
const OTHER = Buffer.from('a completely different payload')

let baseUrl = ''
let server: ReturnType<typeof createServer>
let workDir = ''

before(async () => {
  server = createServer((req, res) => {
    switch (req.url) {
      case '/good':
        res.writeHead(200, { 'content-type': 'application/octet-stream' })
        res.end(BODY)
        return
      case '/wrong':
        res.writeHead(200)
        res.end(OTHER)
        return
      case '/redirect-good':
        res.writeHead(302, { location: '/good' })
        res.end()
        return
      case '/redirect-loop-a':
        res.writeHead(302, { location: '/redirect-loop-b' })
        res.end()
        return
      case '/redirect-loop-b':
        res.writeHead(302, { location: '/redirect-loop-a' })
        res.end()
        return
      case '/redirect-outside':
        res.writeHead(302, { location: 'https://evil.example.com/x.jar' })
        res.end()
        return
      case '/redirect-http':
        res.writeHead(302, { location: 'http://evil.example.com/x.jar' })
        res.end()
        return
      case '/stall':
        // 头发完了就不动了：模拟半死不活的连接（没有 FIN，也没有 RST）
        res.writeHead(200, { 'content-type': 'application/octet-stream' })
        res.write(BODY.subarray(0, 4))
        return
      case '/range': // 支持 Range：带 Range 头就回 206 + 剩余字节
        {
          const header = req.headers.range
          const match = header === undefined ? null : /^bytes=(\d+)-$/.exec(header)
          if (match === null) {
            res.writeHead(200, { 'content-type': 'application/octet-stream' })
            res.end(BODY)
            return
          }
          const from = Number(match[1])
          if (from >= BODY.byteLength) {
            res.writeHead(416, { 'content-range': `bytes */${String(BODY.byteLength)}` })
            res.end()
            return
          }
          res.writeHead(206, {
            'content-type': 'application/octet-stream',
            'content-range': `bytes ${String(from)}-${String(BODY.byteLength - 1)}/${String(BODY.byteLength)}`,
            'content-length': String(BODY.byteLength - from),
          })
          res.end(BODY.subarray(from))
          return
        }
      case '/norange':
        // 忽略 Range，永远回整份：老镜像常见
        res.writeHead(200, { 'content-type': 'application/octet-stream' })
        res.end(BODY)
        return
      default:
        // /redirect-chain/3 → /redirect-chain/2 → … → /good
        {
          const chain = /^\/redirect-chain\/(\d+)$/.exec(req.url ?? '')
          if (chain !== null) {
            const left = Number(chain[1])
            res.writeHead(302, {
              location: left === 0 ? '/good' : `/redirect-chain/${left - 1}`,
            })
            res.end()
            return
          }
        }
        res.writeHead(404)
        res.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const addr = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${addr.port}`
  workDir = mkdtempSync(join(tmpdir(), 'blockpilot-dl-'))
})

after(async () => {
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  rmSync(workDir, { recursive: true, force: true })
})

const direct: Mirror = { name: 'direct', credit: 'direct', rewrite: (url: URL) => url.toString() }

function task(path: string, name = 'x.jar'): DownloadTask {
  return {
    url: `${baseUrl}${path}`,
    fileName: name,
    destPath: join(workDir, name),
    expectedSize: BODY.byteLength,
    hashes: { sha1: SHA1 },
  }
}

const signal = new AbortController().signal

test('正常下载并校验哈希', async () => {
  const t = task('/good', 'ok.jar')
  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.skipped, false)
  assert.equal(out.source, 'direct')
  assert.equal(out.bytes, BODY.byteLength)
  assert.deepEqual(readFileSync(t.destPath), BODY)
})

test('已存在且校验通过时跳过', async () => {
  const t = task('/good', 'ok.jar')
  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.skipped, true)
  assert.equal(out.source, 'cache')
})

test('内容与哈希不符时拒绝落盘', async () => {
  const t = task('/wrong', 'bad.jar')
  // 内容不对时哈希一定不符，不再靠大小兜底：哈希是唯一裁判
  await assert.rejects(() => downloadOne(t, [direct], signal), /hash mismatch/)
  assert.equal((await verifyExisting(t)).reason, 'missing')
})

test('索引里的 fileSize 与真实字节数不符，但哈希对得上时接受', async () => {
  // Modrinth 上真实存在的漂移：index fileSize 比 CDN 少 1 字节，sha1 完全一致
  const t: DownloadTask = { ...task('/good', 'drift.jar'), expectedSize: BODY.byteLength - 1 }
  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.skipped, false)
  assert.equal(out.sizeMismatch, true)
  assert.deepEqual(readFileSync(t.destPath), BODY)
})

test('哈希与体积都不符时报错里带上体积差', async () => {
  const t: DownloadTask = { ...task('/wrong', 'bad2.jar'), expectedSize: 1 }
  await assert.rejects(() => downloadOne(t, [direct], signal), /体积 \d+ 与索引 1 也不符/)
})

test('一个源失败后降级到下一个源', async () => {
  const t = task('/good', 'fallback.jar')
  const broken: Mirror = {
    name: 'broken',
    credit: 'broken',
    rewrite: () => `${baseUrl}/404`,
  }
  const out = await downloadOne(t, [broken, direct], signal)
  assert.equal(out.source, 'direct')
  assert.equal(out.attempts.length, 2)
  assert.equal(out.attempts[0]?.ok, false)
  assert.equal(out.attempts[1]?.ok, true)
})

test('镜像返回错误内容会被哈希挡下，不会污染磁盘', async () => {
  const t = task('/good', 'poisoned.jar')
  const liar: Mirror = {
    name: 'liar',
    credit: 'liar',
    rewrite: () => `${baseUrl}/wrong`,
  }
  // liar 先上，返回错误内容 → 哈希不符 → 降级到 direct 成功
  const out = await downloadOne(t, [liar, direct], signal)
  assert.equal(out.source, 'direct')
  assert.deepEqual(readFileSync(t.destPath), BODY)
})

test('没有哈希的任务被拒绝下载', async () => {
  const t: DownloadTask = { ...task('/good', 'nohash.jar'), hashes: {} }
  await assert.rejects(() => downloadOne(t, [direct], signal), /没有 sha1\/sha512/)
})

test('已有文件哈希不符时会重新下载覆盖', async () => {
  const t = task('/good', 'stale.jar')
  writeFileSync(t.destPath, 'stale content')
  assert.equal((await verifyExisting(t)).reason, 'mismatch')
  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.skipped, false)
  assert.deepEqual(readFileSync(t.destPath), BODY)
})

test('连接卡住时按空闲超时中止：不留成品，.part 留给下次续传', async () => {
  const t = task('/stall', 'stall.jar')
  await assert.rejects(
    () => downloadOne(t, [direct], signal, { idleTimeoutMs: 500 }),
    /没有收到数据/,
  )
  assert.equal(existsSync(t.destPath), false)
  // 半成品改名成 .part 保留：这正是断点续传的前提（ADR-0056）
  assert.equal(existsSync(`${t.destPath}.part`), true)
  // 锁必须释放，否则下次会被判成「别的进程在写」
  assert.equal(existsSync(`${t.destPath}.part.lock`), false)
})

test('写盘失败（.part 被占成目录）不会变成 uncaughtException', async () => {
  const t = task('/good', 'blocked.jar')
  // 模拟磁盘写满 / 杀软锁文件：createWriteStream 打开失败时错误发生在
  // 「等下一个网络块」的间隙，没有 error 监听就会带堆栈崩掉整个进程
  mkdirSync(`${t.destPath}.part`, { recursive: true })
  await assert.rejects(
    () => downloadOne(t, [direct], signal),
    (err: Error) => {
      assert.equal(err.name, 'NetworkError')
      assert.match(err.message, /EISDIR|EPERM|directory/i)
      return true
    },
  )
})

test('域名白名单收在下载层：陌生域名默认拒绝，--allow-host 才能放行', () => {
  assert.throws(() => assertSafeDownloadUrl('https://evil.example.com/x.jar'), /不在白名单/)
  assert.doesNotThrow(() =>
    assertSafeDownloadUrl('https://evil.example.com/x.jar', ['evil.example.com']),
  )
  assert.doesNotThrow(() =>
    assertSafeDownloadUrl('https://mirror.example.com/x.jar', ['.example.com']),
  )
  // 后缀规则不能放行 http：协议检查独立于域名
  assert.throws(
    () => assertSafeDownloadUrl('http://evil.example.com/x.jar', ['.example.com']),
    /只允许 https/,
  )
})

test('重定向到同一主机时照常下载，finalUrl 是最终落点', async () => {
  const t = task('/redirect-good', 'redirected.jar')
  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.bytes, BODY.byteLength)
  assert.equal(out.finalUrl, `${baseUrl}/good`)
  assert.deepEqual(readFileSync(t.destPath), BODY)
})

test('重定向到白名单外的域名被拒绝，不留半成品（issue #21）', async () => {
  const t = task('/redirect-outside', 'outside.jar')
  await assert.rejects(
    () => downloadOne(t, [direct], signal),
    /重定向被拒绝：拒绝下载：域名不在白名单/,
  )
  assert.equal(existsSync(t.destPath), false)
})

test('重定向降级到 http 被拒绝', async () => {
  const t = task('/redirect-http', 'downgrade.jar')
  await assert.rejects(
    () => downloadOne(t, [direct], signal),
    /重定向被拒绝：拒绝下载：只允许 https/,
  )
})

test('重定向循环被识别，不会一直跟到上限', async () => {
  const t = task('/redirect-loop-a', 'loop.jar')
  await assert.rejects(() => downloadOne(t, [direct], signal), /重定向循环/)
})

test('重定向跳数有上限，正常链路不受影响', async () => {
  const ok = await downloadOne(task('/redirect-chain/3', 'chain-ok.jar'), [direct], signal)
  assert.equal(ok.bytes, BODY.byteLength)

  await assert.rejects(
    () => downloadOne(task('/redirect-chain/8', 'chain-too-long.jar'), [direct], signal),
    /重定向超过 5 跳/,
  )
})

test('每一跳都过白名单：公网地址不能把下载引到本机（SSRF）', () => {
  // 真实链路：GitHub Release 资产从 github.com 跳到 release-assets.githubusercontent.com
  assert.equal(
    resolveRedirectTarget(
      new URL('https://github.com/x/y/releases/download/v1/z.zip'),
      'https://release-assets.githubusercontent.com/github-production-release-asset/x',
    ).hostname,
    'release-assets.githubusercontent.com',
  )
  // 公网 → 本机：这就是 SSRF 想拿到的那一跳
  assert.throws(
    () =>
      resolveRedirectTarget(
        new URL('https://cdn.modrinth.com/data/x.jar'),
        'https://127.0.0.1:8080/admin',
      ),
    /拒绝重定向到本机地址/,
  )
  // 本机 → 本机：E2E 的本地服务与本机镜像还要能用
  assert.equal(
    resolveRedirectTarget(new URL('http://127.0.0.1:1234/a'), '/b').href,
    'http://127.0.0.1:1234/b',
  )
  // 陌生域名照旧拒绝，错误信息说明发生在重定向这一跳
  assert.throws(
    () => resolveRedirectTarget(new URL('https://github.com/a'), 'https://evil.example.com/x.jar'),
    /重定向被拒绝：.*不在白名单/,
  )
})

test('所有源都失败时抛 NetworkError，带地址与各源原因（issue #6）', async () => {
  const t = task('/missing', 'nope.jar')
  await assert.rejects(
    () => downloadOne(t, [direct], new AbortController().signal),
    (err: Error & { url?: string }) => {
      // 不是裸 Error：CLI 靠这个类型走「网络错误」分支，而不是 unexpected error
      assert.equal(err.name, 'NetworkError')
      assert.equal(err.url, t.url)
      assert.match(err.message, /无法访问/)
      assert.match(err.message, /所有源都失败/)
      assert.match(err.message, /direct: HTTP 404/)
      return true
    },
  )
})

test('断点续传：已有片段时只请求剩余字节，哈希仍覆盖整份', async () => {
  const t = task('/range', 'resume.jar')
  const half = Math.floor(BODY.byteLength / 2)
  writeFileSync(`${t.destPath}.part`, BODY.subarray(0, half))

  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.resumed, true)
  assert.equal(out.bytes, BODY.byteLength)
  assert.deepEqual(readFileSync(t.destPath), BODY)
  // 片段与锁都不该留下
  assert.equal(existsSync(`${t.destPath}.part`), false)
  assert.equal(existsSync(`${t.destPath}.part.lock`), false)
})

test('服务器忽略 Range 时退回整份下载，结果仍然正确', async () => {
  const t = task('/norange', 'norange.jar')
  writeFileSync(`${t.destPath}.part`, BODY.subarray(0, 10))

  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.resumed, undefined)
  assert.deepEqual(readFileSync(t.destPath), BODY)
  assert.equal(existsSync(`${t.destPath}.part`), false)
})

test('片段前缀是坏的：哈希不符，坏片段被丢掉', async () => {
  const t = task('/range', 'bad-part.jar')
  const half = Math.floor(BODY.byteLength / 2)
  writeFileSync(`${t.destPath}.part`, Buffer.alloc(half, 0x41))

  await assert.rejects(() => downloadOne(t, [direct], signal), /hash mismatch/)
  assert.equal(existsSync(`${t.destPath}.part`), false, '坏片段必须删掉，不能拿去续传')
  assert.equal(existsSync(`${t.destPath}.part.lock`), false)
})

test('片段已经下满但哈希没过：丢掉重下，不当作续传', async () => {
  const t = task('/good', 'full-part.jar')
  writeFileSync(`${t.destPath}.part`, Buffer.alloc(BODY.byteLength, 0x41))

  const out = await downloadOne(t, [direct], signal)
  assert.equal(out.resumed, undefined)
  assert.deepEqual(readFileSync(t.destPath), BODY)
})
