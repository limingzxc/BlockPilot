# 0051. 单测与源码并置

- **Status**: Accepted
- **Date**: 2026-11-29
- **Deciders**: @liming
- **Related**: ADR-0040（边界与守卫）、`docs/agents/code-style.md`

## Context

`src/` 下 180 个源文件、72 个测试文件，测试与被测模块同目录同名（`lock.ts` ↔
`lock.test.ts`）。这个选择一直是隐式的：它由 `package.json` 的 glob、`tsconfig.build.json`
的排除、`biome.json` 的 overrides 和 `src/core/architecture.test.ts` 的过滤共同维持，
没有一处写清楚为什么。

代价是可预期的——新来的人第一反应是建 `test/` 镜像目录，改完发现四处都要跟着动，
而漏掉任何一处的表现都不是「测试红了」，是「构建产物里混进测试」或「依赖图里多出环」。

## Decision

**单测并置在被测模块旁边，命名 `<module>.test.ts`。** 四条配套机制缺一不可：

| 机制 | 位置 | 不做会怎样 |
|---|---|---|
| 发现 | `package.json` 的 `tsx --test "src/**/*.test.ts"` | 没有 runner 配置，靠 glob；引号不能去（见 CONTRIBUTING 的 CI 一节） |
| 构建排除 | `tsconfig.build.json` 的 `exclude` | `dist/` 与 npm 包里带上测试 |
| 守卫过滤 | `architecture.test.ts` 跳过 `.test.ts` | 测试对生产模块的 import 被算成依赖边，环检测误报 |
| Lint 豁免 | `biome.json` 的 `**/*.test.ts` override | 测试里为构造用例而写的非空断言与字面量键全变 error |

## Consequences

**Positive**

- 测试里的 import 说明符与生产代码完全相同（`./lock.js`），验证的是真实的模块解析路径，
  不需要别名或路径映射。
- 架构守卫能用自己的位置定位被扫描的树（`dirname(fileURLToPath(import.meta.url))` 就是
  `CORE`），不用反向推导。
- 「改任何 `core/` 模块都该带一条测试」靠目录可见性执行：打开目录就看见缺哪条。
- 没有第二棵镜像树要维护，重命名模块时测试跟着走。

**Negative**

- 构建必须显式排除，否则发布物含测试——这条不会自己报错，只能靠人记得。
- Lint 必须为测试单独一组规则；豁免范围一旦放宽过头，会顺着 `.test.ts` 漏进生产代码。
- `ls src/core` 在视觉上确实混杂，靠命名后缀区分。
- 覆盖率按文件看不直观：59 个同名配对之外，`src/cli/commands/` 的 20 个命令文件没有单测，
  容易被误读成遗漏——那是分工，CLI 表面归 `scripts/e2e.ts` 黑盒。

## Alternatives considered

| 方案 | 否决理由 |
|---|---|
| `test/` 镜像目录 | 目录结构复制一份；测试 import 要写 `../src/...`，与产物结构脱钩；模块重命名时路径漂移 |
| `test/` 平铺 + tsconfig 路径别名 | 测试与生产走两套模块解析，别名本身成为需要维护的契约 |
| 按测试类型分（unit / integration） | 本仓库的分层是 core / cli / mcp，不是测试类型；再按类型分一次会与 `architecture-map.md` 冲突 |

## 验证

- `src/core/architecture.test.ts`：扫描时过滤 `.test.ts`，分层与环基线当前为零
- `npm run build` 后 `ls dist/core` 不含 `.test.js`
- `scripts/e2e.ts` 只通过 `dist/cli/index.js` 与 MCP stdio 调用，不 import 源码——
  黑盒测试不参与并置约定
