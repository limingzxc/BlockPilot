import Schema from '@deepseek-ai/schemastery'
import { defaultRoot } from 'blockpilot'

/**
 * 插件配置。
 *
 * 只走 `cordis.patch.yml`；不做设置卡片。所有可调参数都有默认值，
 * 用户只需要给 `root`（或让它在 Windows 上落到 %APPDATA%\BlockPilot）。
 */
export interface Config {
  /** 游戏根目录；写操作只允许在这里 */
  root: string
  /** 默认实例名 */
  instance: string
  /** 镜像优先（CLI 的 --china） */
  china: boolean
  /** CurseForge 镜像回落 */
  allowCfMirror: boolean
  /** 是否注册写工具（deploy / install） */
  allowWrite: boolean
  /** 写工具是否走 DSH 审批 */
  writeApproval: 'always' | 'never'
  /** Forge / NeoForge installer 用的 java */
  java?: string
  /** 传给 deploy / installer 的代理 */
  proxy?: string
  /** 下载并发 */
  concurrency: number
  /** 预检渲染上限 */
  maxFindings: number
  /** 读工具的可选收紧；不设置则不限制 */
  allowedRoots?: string[]
  /** 有 jobs 服务时是否后台跑 deploy / install */
  background: boolean
}

export const Config: Schema<Config> = Schema.object({
  root: Schema.string().default(defaultRoot()),
  instance: Schema.string().default('default'),
  china: Schema.boolean().default(false),
  allowCfMirror: Schema.boolean().default(true),
  allowWrite: Schema.boolean().default(false),
  writeApproval: Schema.union(['always', 'never']).default('always'),
  java: Schema.string(),
  proxy: Schema.string(),
  concurrency: Schema.number().default(4),
  maxFindings: Schema.number().default(50),
  allowedRoots: Schema.array(Schema.string()),
  background: Schema.boolean().default(true),
})
