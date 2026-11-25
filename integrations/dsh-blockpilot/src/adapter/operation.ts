import type { Operation } from 'blockpilot'
import { BlockPilotToolError } from './errors.js'

/** 进度节流窗口；一次 deploy 会产生数百条文件级事件，不能直接透传。 */
const PROGRESS_INTERVAL_MS = 500

/**
 * 消费一个 Operation，把事件流收敛成 DSH 工具需要的形状：
 * - `result` → canonical value
 * - `failed` → BlockPilotToolError（保留 code / hint）
 * - `progress` → 节流后的回调（后台 job 用来 updateProgress）
 * - 取消 → 让 AbortError 原样传播，DSH 会映射成 ABORTED
 */
export async function collectOperation<T>(
  op: Operation<T>,
  signal: AbortSignal,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<T> {
  let last = 0

  for await (const ev of op.run(signal)) {
    switch (ev.type) {
      case 'result':
        return ev.value
      case 'failed':
        throw new BlockPilotToolError(ev.code, ev.message, ev.hint)
      case 'progress': {
        const now = Date.now()
        if (onProgress !== undefined && now - last >= PROGRESS_INTERVAL_MS) {
          last = now
          onProgress(ev.done, ev.total, ev.label)
        }
        break
      }
      default:
        // log / artifact / done 不直接进模型；后台 job 里可以另行 append。
        break
    }
  }

  if (signal.aborted) {
    throw signal.reason ?? new DOMException('Aborted', 'AbortError')
  }
  throw new BlockPilotToolError('NO_RESULT', `operation ${op.id} finished without a result`)
}
