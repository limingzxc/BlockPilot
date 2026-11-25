import { HarnessError } from '@deepseek-ai/dsh-llm'

/**
 * BlockPilot 的失败 → DSH 的 HarnessError。
 *
 * `code` 保留 BlockPilot 的机器码（NETWORK_ERROR / LOCK_NOT_FOUND / ...），
 * `hint` 保留可执行的建议。两者都不能丢：模型和日志都靠 code 路由。
 */
export class BlockPilotToolError extends HarnessError {
  constructor(
    code: string,
    message: string,
    readonly hint?: string,
    options?: ErrorOptions,
  ) {
    super(message, code, options)
    this.name = 'BlockPilotToolError'
  }
}
