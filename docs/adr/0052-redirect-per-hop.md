# 0052. 下载重定向逐跳校验

- **Status**: Accepted
- **Date**: 2026-11-30
- **Deciders**: @liming
- **Related**: ADR-0005（哈希是唯一裁判）、ADR-0040（下载边界）、issue #21

## Context

下载层的信任边界集中在 `assertSafeDownloadUrl`：只允许 https（本机回环例外），
域名必须在白名单内。它只在**初始 URL** 上调用一次，随后用 `fetch(..., { redirect: 'follow' })`
下载。

`follow` 的语义是「跟最多 20 跳，不回头问任何人」。于是白名单只约束了第一跳：

- 白名单里的域名如果有开放跳转，可以被构造成 `https://cdn.modrinth.com/...` →
  `http://127.0.0.1:8080/...`；
- 任何一个 Mirror 都能 302 到内网地址（`169.254.169.254`、`10.0.0.0/8`）；
- 跳到 `file:` 或其它协议时也没有人拦。

哈希校验挡的是「内容不对」，挡不住「请求被发到内网」——SSRF 的损害发生在请求发出时。

## Decision

`fetchToFile` 改成 `redirect: 'manual'`，由 `fetchFollowingRedirects` 手动跟随：

| 规则 | 实现 |
|---|---|
| 每一跳都过白名单与协议检查 | `resolveRedirectTarget` 内部调用 `assertSafeDownloadUrl` |
| 最多 5 跳 | `MAX_REDIRECTS`；超出抛「重定向超过 5 跳」 |
| 循环检测 | `seen` 集合按 `href` 去重，重复即抛「重定向循环」 |
| 公网不能跳本机 | `isLoopback(next) && !isLoopback(from)` 拒绝 |
| 丢掉重定向响应体 | `res.body?.cancel()`，否则连接不释放 |

`Location` 允许相对地址，用 `new URL(location, current)` 解析。错误信息带
「重定向被拒绝」前缀，`downloadOne` 的 `attempts` 里能直接看出失败发生在哪一跳。

## Consequences

**Positive**

- 白名单重新成为「请求边界」而不是「第一跳边界」。
- 循环与超长链有明确错误，不再表现为「下载很慢然后超时」。
- 真实链路不受影响：GitHub Release 资产的两跳、forgecdn → mediafilez 都在白名单内。

**Negative**

- 多一个函数与一组测试；每次重定向多一次 JS 层解析。
- 5 跳是硬上限。现有链路最多两三跳，但理论上存在更长的合法链路，届时改常量。
- 本机 → 公网仍然放行（E2E 的本地服务可能 302 到真实 CDN）；只拦公网 → 本机这个方向。

## Alternatives considered

| 方案 | 否决理由 |
|---|---|
| 保持 `follow`，下载完检查 `res.url` | 请求已经发出去了，SSRF 已经发生；检查的是结果不是边界 |
| `redirect: 'error'`，一律不跟 | GitHub Release、Adoptium、forgecdn 都依赖 302，所有下载都会坏 |
| 自定义 undici dispatcher 做 hook | 多一个与 undici 版本绑定的内部接口；`manual` + 手写循环只用标准 fetch |
| 只拦私网 IP 段 | 需要先解析 DNS，且白名单里本来就没有私网域名的正当用途；按「本机只能从本机跳」更简单 |

## 验证

- `downloader.test.ts`：同主机重定向成功、白名单外拒绝、http 降级拒绝、循环、
  跳数上限、公网 → 本机拒绝（SSRF 用例）、本机 → 本机放行
- `npm run e2e -- --tier 0` 的下载用例仍全绿（本地 HTTP 服务就是「本机 → 本机」）
