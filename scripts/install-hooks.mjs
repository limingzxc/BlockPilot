/**
 * `npm install` 时把 `.githooks` 接上。
 *
 * 不接线的后果很具体：提交前跑 lint + typecheck 这件事只写在 CONTRIBUTING 里，
 * 靠人记；记不住的结果就是带着类型错误提交，而 CI 要等推上去才发现。
 *
 * 不在 git 仓库里（例如从 tarball 安装）时静默跳过——装包不该因此失败。
 */
import { execFileSync } from 'node:child_process'

try {
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' })
  console.log('githooks: 提交前会跑 lint + typecheck')
} catch {
  // 没有 git，或当前目录不是仓库：跳过，不影响安装
}
