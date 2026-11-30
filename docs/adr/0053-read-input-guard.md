# 0053. 读工具的输入边界只有一处

- **Status**: Accepted
- **Date**: 2026-11-30
- **Deciders**: @liming
- **Related**: ADR-0037（报告装配只有一处）、ADR-0040（路径边界）、issue #22

## Context

`diagnose_crash` 把日志内容交给模型，两个消费者各自决定能读什么：

- MCP 只看扩展名（`.log` / `.txt`），`readFileSync` 整份读入，没有大小上限；
  `modsDir` 可以是任意目录，被用来扫 jar 元数据。
- DSH 有 `allowedRoots` 与 20 MB 上限，但 `modsDir` 没走同一条检查；
  目录包含判断是字面 `path.relative`，`allowedRoots` 里放一个指向外部的
  junction，路径看起来仍在根目录内。

两份实现已经分叉，且分叉点正好是「谁会泄露什么」：MCP 没有大小限制，
DSH 的允许目录能被符号链接绕过。

## Decision

新增 `src/core/diagnostics/input.ts`，读输入的三条边界只在这里：

| 边界 | 规则 |
|---|---|
| 类型 | 只接受 `.log` / `.txt`（大小写不敏感），必须是文件 |
| 大小 | 默认 `MAX_LOG_BYTES` = 20 MB；`readFileSync` **之前**先看 stat |
| 目录 | 配置了 `allowedRoots` 时，路径的 **realpath** 必须落在某个根的 realpath 内 |

`assertLogFile` / `assertModsDir` / `assertInsideAllowedRoots` 抛 `BlockPilotError`，
带稳定 code：`LOG_NOT_FOUND`、`BAD_LOG`、`LOG_TOO_LARGE`、`MODS_DIR_NOT_FOUND`、
`BAD_MODS_DIR`、`PATH_OUTSIDE_ALLOWED_ROOTS`。

两个消费者只做接线与错误翻译：

- MCP 从 `BLOCKPILOT_ALLOWED_ROOTS` 读允许目录（系统路径分隔符，和 `PATH` 一样）；
  守卫失败转成 `isError`，文本是 `CODE: message` + hint。
- DSH 的 `adapter/guard.ts` 只把 `BlockPilotError` 翻成 `BlockPilotToolError`，
  规则一行都不复制；`allowedRoots` 继续来自插件配置。

另外 `createDiagnose` 增加 `maxBytes`（默认 20 MB），在 op 内部再挡一次：
消费者忘了守卫时，库调用也不会把 500 MB 的日志读进内存。

## Consequences

**Positive**

- 改规则只改一处；两边不会再出现「MCP 能读 50 MB、DSH 不能」这类分叉。
- 符号链接 / junction 绕不过允许目录：比较的是 realpath，而不是字面路径。
- 显式传错 `modsDir` 会给出 `MODS_DIR_NOT_FOUND`/`BAD_MODS_DIR`，不再静默退化成空索引。

**Negative**

- CLI 的 `diag` 也吃 20 MB 默认上限（这是行为变化）。超限时给 `LOG_TOO_LARGE`
  与「先截取崩溃附近的内容」的提示，暂时没有调大的 flag。
- `allowedRoots` 缺省为空 = 不限制目录，只保留扩展名与大小边界。它保护的是
  「模型被诱导读任意文件」，不是「本机用户读自己的文件」；要更强隔离得显式配置。
- realpath 解析对网络盘可能慢；每次检查多两次 `realpathSync`，相对读日志可忽略。

## Alternatives considered

| 方案 | 否决理由 |
|---|---|
| 规则留在各消费者，互相抄 | 已经分叉过一次；守卫最怕两份实现悄悄不同步 |
| 拒绝所有符号链接（lstat 逐段） | 会误伤合法的 symlink 实例目录；Windows 的 junction 是移动 mods 目录的常见手段 |
| 默认允许目录 = 进程 cwd | MCP 的 cwd 由启动它的客户端决定，等于随机值，比不设更糟 |
| 只在 `createDiagnose` 里挡 | 那时已经拿到路径，扩展名与目录规则不属于分析逻辑；而且消费者需要更早的稳定码 |

## 验证

- `src/core/diagnostics/input.test.ts`：扩展名、不存在、稀疏文件超限、
  允许目录内外、junction 逃逸、`modsDir` 四种失败
- `scripts/e2e.ts` E2E-029：真实 MCP stdio 调 `diagnose_crash`，21 MB 日志返回
  `LOG_TOO_LARGE`，之后服务仍能正常响应
- `integrations/dsh-blockpilot/test/guard.test.ts`：错误码翻译后仍是
  `LOG_TOO_LARGE` / `MODS_DIR_NOT_FOUND` / `PATH_OUTSIDE_ALLOWED_ROOTS`
