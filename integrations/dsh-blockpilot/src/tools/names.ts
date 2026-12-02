/**
 * 工具名的唯一来源。
 *
 * 注册函数各自在 `src/tools/*.ts` 里声明名字（DSH 的注册 API 需要完整定义），
 * 这里汇总一份供测试比对：源码字面量、这份清单、README 的工具节三者必须一致。
 * 工具名是给模型和用户看的契约，改名等于破坏调用方，漏改文档会让商店卡片与
 * README 说的是另一套东西。
 */
export const READ_TOOLS = [
  'blockpilot_preflight',
  'blockpilot_diagnose',
  'blockpilot_verify',
  'blockpilot_logs',
  'blockpilot_update_check',
  'blockpilot_launch',
  'blockpilot_java',
  'blockpilot_accounts',
  'blockpilot_instances',
  'blockpilot_mods',
] as const

export const WRITE_TOOLS = [
  'blockpilot_deploy',
  'blockpilot_install',
  'blockpilot_setup',
  'blockpilot_assets',
  'blockpilot_loader',
  'blockpilot_config',
  'blockpilot_java_install',
  'blockpilot_mod_toggle',
  'blockpilot_create',
] as const

export const TOOL_NAMES = [...READ_TOOLS, ...WRITE_TOOLS] as const
