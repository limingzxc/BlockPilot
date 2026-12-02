/**
 * 稳定错误码。
 *
 * `BlockPilotError.code` 与 `Op.failed` 的码会原样出现在 CLI、MCP 与 DSH 的输出里，
 * 模型和用户靠它路由。码是契约：文案可以改，码不能改。
 *
 * 新增一条必须同时改三处：这里、`docs/agents/error-codes.md`、以及引用处的测试或断言。
 * `error-codes.test.ts` 会扫源码里的字面量，漏登记会红。
 */
export const ERROR_CODES = [
  'AUTH_TIMEOUT',
  'AUTH_UNEXPECTED',
  'BAD_LOG',
  'BAD_MODPACK',
  'BAD_MODS_DIR',
  'BAD_MOD_NAME',
  'CONFIG_CORRUPT',
  'INSTALLER_FAILED',
  'INSTALLER_NO_OUTPUT',
  'INSTANCE_DIR_MISSING',
  'INSTANCE_EXISTS',
  'INTERNAL',
  'JAVA_EXECUTABLE_MISSING',
  'JAVA_NOT_FOUND',
  'JAVA_PROBE_FAILED',
  'JAVA_VERSION_MISMATCH',
  'LOADER_FAILED',
  'LOADER_UPDATE_NO_RESULT',
  'LOCK_CORRUPT',
  'LOCK_NOT_FOUND',
  'LOG_NOT_FOUND',
  'LOG_TOO_LARGE',
  'MODS_DIR_NOT_FOUND',
  'MOD_NOT_FOUND',
  'NEED_JAVA',
  'NETWORK_ERROR',
  'NO_FABRIC_FOR_VERSION',
  'NO_HASH',
  'NO_INSTALLER_VERSION',
  'NO_QUILT_FOR_VERSION',
  'NO_QUILT_PROFILE',
  'PACK_DOWNLOAD_FAILED',
  'PACK_NOT_FOUND',
  'PACK_NO_FILE',
  'PACK_QUERY_FAILED',
  'PACK_UNSAFE_NAME',
  'PATH_OUTSIDE_ALLOWED_ROOTS',
  'TARGET_NOT_FOUND',
  'UNSUPPORTED_LOADER',
  'VANILLA_FAILED',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]
