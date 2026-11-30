# 0054. 核心与插件各自独立版本

- **Status**: Accepted
- **Date**: 2026-12-01
- **Deciders**: @liming
- **Related**: `docs/agents/dsh-plugin-plan.md` Q14、`docs/agents/dsh-release.md`

## Context

仓库里有两个可独立安装的包：

- `blockpilot`（core）是产品：CLI、库、MCP 服务。它的 `0.x` minor 说明公共面
  （Operation、事件、布局、错误码）是否稳定。
- `dsh-blockpilot` 是可选适配层，只对 DSH 用户有意义。它的 `0.x` 说明与 DSH 宿主
  （`0.2.2` / `0.2.3` 两条线）的适配关系。

两条发布动因不同：core 跟 Minecraft 版本、加载器与自身 API 走；插件跟 DSH 的
peer 范围、商店目录元数据走。2026-11-30 至 12-01 的连续四次发布没有一次同时改两边：

| 发布 | 动因 | 另一边 |
|---|---|---|
| core 0.3.1 | README 与 npm description | 未改 |
| core 0.3.2 | `version-info.ts` 的版本常量 | 未改 |
| 插件 0.1.1 | 放宽 DSH peer 范围 | 未改 |
| 插件 0.1.2 | `dsh.catalog`、图标、守卫 | 未改 |

问题只剩一个：这两个号怎么配对，要不要统一。

## Decision

两者各自独立 semver，不做锁步。

- core 的版本只在 core 的公共面变化时升；插件的版本只在插件自身契约（工具、配置、
  DSH 兼容范围）变化时升。插件不因为 core 升版而跟着升，除非它要放宽依赖范围。
- 配对关系只声明在两处，且由测试钉住（`integrations/dsh-blockpilot/test/compat-matrix.test.ts`）：
  - `dependencies.blockpilot` 的范围（发布形态为 `~0.3.0`）
  - README 的兼容矩阵 `| 0.3.x | 0.1.x | 0.2.x |`
- 矩阵的每一个格子都要能被机器验证：核心列对应依赖范围的最低 minor；插件列对应
  `package.json` 的 major.minor；DSH 列对应 `engines.dsh` 的最低 minor 与上界。
- 发布顺序固定：core 先发 → 插件在需要放宽范围时同批发 → 索引补条目。
  插件发布前的 `prepublishOnly` 强制依赖是 `~0.3.0`。

## Consequences

**Positive**

- 两个 semver 信号各自有意义：core 升 minor 是真的公共面变更，插件升 minor 是真的
  DSH 适配变化，用户不会被无关的号带着走。
- 插件用户被固定在验证过的 core 上：`~0.3.0` 让 core 0.4 发布后，只装插件的人
  仍拿到 0.3.x，而不是被依赖解析悄悄拖上去。
- DSH 换线（0.2.2 → 0.2.3）不需要动 core，core 也不需要为此发版。
- 空发布消失：这四次发布如果锁步，会多出四次「另一边什么都没改」的版本。

**Negative**

- 用户多一次查表：装插件前要知道配哪个 core。矩阵与 README 的一句话声明覆盖了
  这个成本，且装插件时 npm 会按依赖范围自动解析。
- 插件可能比 core 发得更频繁（两天内 0.1.1 → 0.1.2），npm 上看起来更碎。
- 矩阵与依赖范围是手工维护的，靠测试兜底；测试红时必须同时改两处，不能只改一处。

## Alternatives considered

| 方案 | 否决理由 |
|---|---|
| 锁步同版本（两边都 0.3.x） | 造出大量「另一边没变」的空发布；core 0.4 时插件仍要发一次放宽范围，并不省次数；两个 semver 信号互相污染 |
| 插件把 core 打进自己的 tarball | 同进程会出现两份 core，实例与账号状态可能分裂；tarball 变大，依赖解析冲突更难解释 |
| 插件版本跟随 DSH 主版本 | 把插件版本绑在宿主上，宿主换线就要跳号；插件的 API 与宿主版本无关 |
| 只保留一个包（插件并入 core） | 非 DSH 用户被迫安装 DSH 相关依赖；core 的「无宿主依赖」是它可被复用的前提 |

## 验证

- `integrations/dsh-blockpilot/test/compat-matrix.test.ts`：三格分别对 README 自述的
  依赖范围、`package.json` 版本、`engines.dsh` 的最低版与上界；`dependencies.blockpilot`
  写成 `file:../..` 时改用 README 的自述范围，发布形态还会比对实际依赖是否与之一致。
- 发布 runbook 的 `prepublishOnly` 拒绝非 `~0.3.0` 的依赖，防止发布形态漏改。
- 2026-12-01 实发：core 0.3.2 与插件 0.1.2 独立发布，`dsh plugin add` 从 npm 装到
  0.1.2 并解析 core 0.3.2，`--dump-config` 出现插件层。
