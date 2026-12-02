/** verify 域事件载荷。 */
export interface VerifyPayloads {
  'verify.start': { readonly files: number; readonly complete: boolean }
  'verify.done': {
    readonly checked: number
    readonly ok: number
    readonly issues: number
    /** 改名成 `.disabled` 的模组数：文件在，但没参与哈希核对（ADR-0041 修订） */
    readonly disabled: number
    readonly complete: boolean
  }
}
