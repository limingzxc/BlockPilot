import type { JsonValue } from '@deepseek-ai/dsh-util-values'

/**
 * BlockPilot 的报告都是纯 JSON（preflight / diag / verify / update 都已实测
 * 可无损 JSON 化）。它们的 TS 接口没有 index signature，不能直接赋给
 * `JsonValue`；这个函数把运行时断言收在一处，避免每个工具各写一次 `as`。
 */
export function asJson<T>(value: T): JsonValue {
  return value as unknown as JsonValue
}
