# 0050. 消费骨架回到 core：consumeEvents

- **Status**: Accepted
- **Date**: 2026-11-25
- **Deciders**: @liming
- **Related**: ADR-0001（事件流）、ADR-0023（架构评审）、ADR-0040（边界）

## Context

ADR-0023 把 `collect()` 当作 Renderer 的 seam，理由是「从零调用变成被测试真实使用」。但到 2026-11 为止：

- `collect()` 在生产代码里 **0 调用**，40+ 处全在 `.test.ts`
- 同一段「遍历事件流 → 取 result / 抛 failed」的循环被写了三遍：`cli/consume/index.ts`、`mcp/server.ts`（preflight 与 diag 各一遍）
- DSH 插件计划 §6.1 又设计了第四份 `collectOperation`

ADR-0001 的「Consumer 之间不共享代码」被套用到了循环骨架上。但消费骨架不是输出形态：CLI 要单行刷新、MCP 要发通知、DSH 要节流，这些差异都在回调里，不在循环里。

## Decision

core 新增 `src/core/events/consume.ts`：

```ts
export interface EventSink<T, R> {
  readonly onEvent?: (ev: OpEvent<T>) => void | Promise<void>
  readonly onProgress?: (ev: ProgressEvent) => void | Promise<void>
  readonly onLog?: (ev: LogEvent) => void | Promise<void>
  readonly onArtifact?: (ev: ArtifactEvent) => void | Promise<void>
  readonly onResult: (value: T) => R | Promise<R>
  readonly onFailed: (ev: FailedEvent) => R | Promise<R>
  readonly onEnd: () => R | Promise<R>
}

export async function consumeEvents<T, R>(
  events: AsyncIterable<OpEvent<T>>,
  sink: EventSink<T, R>,
): Promise<R>
```

四条约束：

1. **接受 `AsyncIterable` 而不是 `Operation`**。`operation.ts` 的 `collect` 也基于它，反向 import 会形成文件级循环，而 `KNOWN_FILE_CYCLES` 的基线是零。
2. **不做渲染、不算退出码、不决定异常**。骨架只做遍历与分发。
3. **`onEnd` 必填**。三个 Consumer 的兜底各不相同（CLI 返回 1、MCP 返回 isError、测试抛错），显式写出来比返回 `undefined` 哨兵更难漏。
4. **`onEvent` 只给 `--events` 透传用**。普通模式下 CLI 不传它。

`collect` 变成薄封装，签名与行为不变；CLI 的 `consume`、MCP 的两个工具都改走它。公共面新增 `consumeEvents` / `EventSink`，DSH 插件不再需要自己的 `collectOperation`。

## Consequences

**Positive**

- 循环骨架从 4 份变 1 份；MCP 的两个工具各少约 25 行。
- 新增 Consumer（DSH）不必重写消费循环，只需提供 sink。
- `onEnd` 必填后，「流结束但没有 result」不再可能被静默忽略。
- `collect` 从「只有测试用的公共 API」变成真正的薄封装。

**Negative**

- 多一层回调间接；调试消费逻辑时要多跳一个文件。
- `EventSink` 有 6 个字段，比原来的 `OpUi` 更宽；简单场景要写 3 个必填回调。
- 每个事件分发多一次 `await`（微任务），对每秒数百条进度事件有可忽略的开销。

## Alternatives considered

| 方案 | 否决理由 |
|---|---|
| 删掉 `collect`，只留测试辅助 | MCP 的两段循环仍然重复，DSH 还要写第三份 |
| 把骨架放 `cli/consume`，MCP 引用 CLI | core 不能反向依赖，CLI 也不能被 MCP 依赖（ADR-0001 分层） |
| 骨架接受 `Operation` | `operation.ts` 与 `consume.ts` 互相 import，触发零基线循环守卫 |
| 返回 `R \| undefined` 代替 `onEnd` | `undefined` 可能是一个合法的 result，哨兵不可靠 |

## 验证

- `npm test`：`collect` 的 40+ 处调用行为不变
- `npm run e2e -- --tier 0`：CLI 的退出码与 `--events` 输出不变
- `npm run smoke:mcp`：两个工具的返回形状不变
- `src/core/architecture.test.ts`：`core/events` 层级未变，无新增文件级循环
