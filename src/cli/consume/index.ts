/**
 * Operation 消费器：把事件流跑完、渲染并映射退出码。
 *
 * 循环骨架在 core 的 `consumeEvents`（ADR-0050）；这里只提供 CLI 的渲染与
 * 退出码策略。ADR-0001 的「consumer 之间不共享代码」仍然成立——共享的是
 * core 里的骨架，不是渲染。
 */
import { consumeEvents } from '../../core/events/consume.js'
import type { OpEvent } from '../../core/events/index.js'
import type { Operation } from '../../core/events/operation.js'
import { C } from '../output/ansi.js'
import { writeProgress } from '../output/progress.js'
import { emitExit, isEventStream, sanitizeEventValue } from '../output/stream.js'

/** Ctrl+C → abort。多个子命令共用的同一行样板。 */
export function createInterrupt(): AbortController {
  const controller = new AbortController()
  process.on('SIGINT', () => controller.abort())
  return controller
}

export interface OpUi<T> {
  /** 缺省：单行刷新 `\r{done}/{total}  {label}` */
  progress?(ev: Extract<OpEvent<never>, { type: 'progress' }>): void
  /** 缺省：dim `· code`。返回前自行决定输出到哪路。 */
  log?(ev: Extract<OpEvent<never>, { type: 'log' }>): void
  /** 缺省：红 `code: message` + dim hint */
  failed?(ev: Extract<OpEvent<never>, { type: 'failed' }>): void
  /** 必填：渲染最终结果。退出码只由 `exitCode` 决定，这里不再返回。 */
  result(value: T): void
  /**
   * 必填：结果的退出码。普通模式和 `--events` 共用这一处，
   * 避免两边各算一遍后漏写一边（install / forge 都漏过）。
   */
  exitCode(value: T): number
  /**
   * `--events` 模式下只要结果值、不要渲染。
   *
   * 串联多个 Operation 的命令（install / run）要在中间步骤拿到 result 继续编排；
   * 非事件模式下走 `result`，这里只在事件模式下补一次捕获。
   */
  capture?(value: T): void
  /**
   * `--events` 模式是否在本次 Operation 结束时写 `exit` 行。
   *
   * 串联多个 Operation 的命令（run / install / forge）只有最后一步该写；
   * 前几步传 false，由调用方在真正结束时统一写。
   */
  readonly exitEvent?: boolean
}

/** `consumeValue` 的结果：退出码 + 中间 Operation 的 result。 */
export interface ConsumedValue<T> {
  readonly code: number
  readonly value: T | undefined
}

/**
 * 串联命令专用：跑完中间 Operation，拿到 result 继续编排。
 *
 * 不要直接 `consume` 再手写 `result`/`capture`——事件模式下 `consume` 只发事件、
 * 不调用 `result`，忘记 `capture` 就会静默拿不到值并提前返回 1（install/run
 * 都踩过一次）。这里把两种模式的捕获收在一处，调用方只关心返回值。
 */
export async function consumeValue<T>(
  op: Operation<T>,
  ui: Omit<OpUi<T>, 'result' | 'capture' | 'exitCode'> & {
    /** 中间步骤的结论码只用于判断「要不要继续」，缺省 0 */
    readonly exitCode?: (value: T) => number
  },
  signal: AbortSignal,
): Promise<ConsumedValue<T>> {
  let value: T | undefined
  const code = await consume(
    op,
    {
      ...ui,
      result: (v) => {
        value = v
      },
      exitCode: (v) => ui.exitCode?.(v) ?? 0,
      capture: (v) => {
        value = v
      },
    },
    signal,
  )
  return { code, value }
}

/**
 * 跑完一个 Operation 并渲染。返回退出码。
 *
 * 没拿到 result 就结束（比如被 abort）返回 1——与各子命令原先的兜底一致。
 */
export async function consume<T>(
  op: Operation<T>,
  ui: OpUi<T>,
  signal: AbortSignal,
): Promise<number> {
  const emit = (payload: object): void => {
    const clean = sanitizeEventValue(payload) as Record<string, unknown>
    process.stdout.write(`${JSON.stringify({ schemaVersion: 1, ...clean })}\n`)
  }

  const eventStream = isEventStream()

  // 两种模式共用的部分：结果的渲染与退出码、失败的兜底、流结束的兜底。
  const shared = {
    onResult: (value: T): number => {
      if (eventStream) {
        ui.capture?.(value)
        const code = ui.exitCode(value)
        if (ui.exitEvent !== false) emitExit(code)
        return code
      }
      ui.result(value)
      return ui.exitCode(value)
    },
    onFailed: (ev: Extract<OpEvent<never>, { type: 'failed' }>): number => {
      if (eventStream) {
        if (ui.exitEvent !== false) emitExit(1)
        return 1
      }
      if (ui.failed !== undefined) {
        ui.failed(ev)
      } else {
        process.stderr.write(`${C.red}${ev.code}${C.reset}: ${ev.message}\n`)
        if (ev.hint !== undefined) process.stderr.write(`${C.dim}${ev.hint}${C.reset}\n`)
      }
      return 1
    },
    onEnd: (): number => {
      if (eventStream && ui.exitEvent !== false) emitExit(1)
      return 1
    },
  }

  if (eventStream) {
    // 事件模式：每个事件原样透传，渲染交给下游消费者
    return await consumeEvents<T, number>(op.run(signal), { ...shared, onEvent: emit })
  }

  return await consumeEvents<T, number>(op.run(signal), {
    ...shared,
    onProgress: (ev) => {
      if (ui.progress !== undefined) ui.progress(ev)
      else writeProgress(ev)
    },
    onLog: (ev) => {
      if (ui.log !== undefined) ui.log(ev)
      else process.stderr.write(`${C.dim}· ${ev.code}${C.reset}\n`)
    },
  })
}
