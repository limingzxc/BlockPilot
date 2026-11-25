/**
 * Operation 消费骨架：遍历事件流，按形态分发给调用方的回调。
 *
 * 这里只有循环与分发——不渲染、不算退出码、不决定异常策略，那些是 Consumer
 * 的事。CLI / MCP / 库调用方共用这一段，差异全部落在回调里（ADR-0050）。
 *
 * 刻意接受 `AsyncIterable` 而不是 `Operation`：`operation.ts` 的 `collect`
 * 也基于这里实现，反向 import 会形成文件级循环。
 */
import type { ArtifactEvent, FailedEvent, LogEvent, OpEvent, ProgressEvent } from './index.js'

export interface EventSink<T, R> {
  /** 每个事件都会先经过这里，含 done。`--events` 模式用它原样透传。 */
  readonly onEvent?: (ev: OpEvent<T>) => void | Promise<void>
  readonly onProgress?: (ev: ProgressEvent) => void | Promise<void>
  readonly onLog?: (ev: LogEvent) => void | Promise<void>
  readonly onArtifact?: (ev: ArtifactEvent) => void | Promise<void>
  /** 收到 result 即结束；返回值成为 consumeEvents 的结果。 */
  readonly onResult: (value: T) => R | Promise<R>
  /** 收到 failed 即结束。 */
  readonly onFailed: (ev: FailedEvent) => R | Promise<R>
  /**
   * 流结束但既没有 result 也没有 failed（例如被 abort）。
   *
   * 必填而不是返回 `undefined`：三个 Consumer 的兜底各不相同（CLI 返回 1、
   * MCP 返回 isError、测试抛错），让它们各自显式写出来，比加一个哨兵值更难漏。
   */
  readonly onEnd: () => R | Promise<R>
}

export async function consumeEvents<T, R>(
  events: AsyncIterable<OpEvent<T>>,
  sink: EventSink<T, R>,
): Promise<R> {
  for await (const ev of events) {
    if (sink.onEvent !== undefined) await sink.onEvent(ev)

    switch (ev.type) {
      case 'progress':
        if (sink.onProgress !== undefined) await sink.onProgress(ev)
        break
      case 'log':
        if (sink.onLog !== undefined) await sink.onLog(ev)
        break
      case 'artifact':
        if (sink.onArtifact !== undefined) await sink.onArtifact(ev)
        break
      case 'result':
        return await sink.onResult(ev.value)
      case 'failed':
        return await sink.onFailed(ev)
      default:
        break
    }
  }

  return await sink.onEnd()
}
