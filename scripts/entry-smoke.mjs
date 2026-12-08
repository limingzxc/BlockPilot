/**
 * 包入口烟测：`package.json` 的 main/types/exports 指到 dist/index.js。
 *
 * CI 里 `npm run build` 只证明 tsc 能产出；这个脚本证明「按包名 import」也能拿到
 * 公共 API。`exports` 写错、`src/index.ts` 漏导出，只有这里会红。
 */
const REQUIRED = {
  createDeploy: 'function',
  resolvePackTarget: 'function',
  pickSources: 'function',
  createPreflight: 'function',
  createDiagnose: 'function',
  assertLogFile: 'function',
  assertModsDir: 'function',
  MAX_LOG_BYTES: 'number',
  ERROR_CODES: 'object',
  createVerify: 'function',
  checkUpdates: 'function',
  updateLoader: 'function',
  createLoaderInstall: 'function',
  createCredentialStore: 'function',
  createContentSources: 'function',
  createInstaller: 'function',
  createClone: 'function',
  createInstance: 'function',
  consumeEvents: 'function',
  deleteInstance: 'function',
  detectHost: 'function',
  instancesDir: 'function',
  listInstances: 'function',
  listLogs: 'function',
  resolveLayout: 'function',
  scanModsDir: 'function',
  setModEnabled: 'function',
  setModsEnabled: 'function',
  Op: 'object',
  // 下面这些是 DSH 适配层值 import 的符号。清单与消费者由
  // `src/index.test.ts` 的「插件用到的每个符号都在这里」钉住——
  // 只靠人记得补，就会像 0.4.0 之前那样漏掉一半。
  assertInsideAllowedRoots: 'function',
  assertInstanceFree: 'function',
  authStorePath: 'function',
  configPath: 'function',
  createAssetsSetup: 'function',
  createJavaInstall: 'function',
  createJavaScan: 'function',
  createLaunchPlan: 'function',
  createVanillaSetup: 'function',
  defaultRoot: 'function',
  isBlockPilotError: 'function',
  loadStore: 'function',
  loaderNeedsJava: 'function',
  readConfig: 'function',
  redactArgs: 'function',
  redactSecrets: 'function',
  requiredJavaMajor: 'function',
  resolveAccount: 'function',
  selectJava: 'function',
  SUPPORTED_LOADERS: 'object',
  writeConfig: 'function',
}

let mod
try {
  mod = await import('blockpilot')
} catch (err) {
  console.error('[entry] 无法 import 包入口；先 npm run build')
  console.error(err)
  process.exit(1)
}

const bad = []
for (const [name, type] of Object.entries(REQUIRED)) {
  if (typeof mod[name] !== type) bad.push(`${name}: 期望 ${type}，实际 ${typeof mod[name]}`)
}
if (typeof mod.Op?.log !== 'function') bad.push('Op.log: 不是函数')

if (bad.length > 0) {
  console.error(`[entry] 公共 API 不完整（${bad.length} 项）`)
  for (const line of bad) console.error(`  - ${line}`)
  process.exit(1)
}

console.log(`[entry] ${Object.keys(REQUIRED).length} 个公共导出可用`)
