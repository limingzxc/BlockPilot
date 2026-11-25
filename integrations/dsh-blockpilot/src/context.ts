import { createContentSources, detectHost, resolveLayout } from 'blockpilot'
import type { Config } from './config.js'

/** CLI 与 MCP 共用同一套装配；插件也走这里，避免 `--china` 的解释各写一份。 */
export function sourcesFor(config: Config) {
  return createContentSources({
    china: config.china,
    allowCfMirror: config.allowCfMirror,
  })
}

/** 工具参数优先，其次配置默认值。 */
export function layoutFor(config: Config, root?: string, instance?: string) {
  const chosenRoot = root !== undefined && root !== '' ? root : config.root
  const chosenInstance = instance !== undefined && instance !== '' ? instance : config.instance
  return resolveLayout(chosenRoot, chosenInstance)
}

/** 宿主检测失败不阻塞工具：没有 Java 结论时，预检仍然能查模组与 assets。 */
export async function hostFor(config: Config) {
  try {
    return await detectHost({ root: config.root })
  } catch {
    return undefined
  }
}
