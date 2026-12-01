# 0055. 零风险档扩容：暴露 launch / java / accounts

- **Status**: Accepted
- **Date**: 2026-12-01
- **Deciders**: @liming
- **Related**: ADR-0040（脱敏发生在产出那一处）、ADR-0054（独立版本）、
  `docs/agents/dsh-plugin-plan.md` Q7 / Q12、`integrations/dsh-blockpilot/src/tools/launch.ts`

## Context

插件的第一个公开版只注册 5 个只读工具，并把「不暴露 `run` / `launch` / `login` /
`accounts`」写进了非目标。理由是这四类都会写盘或碰身份。

实际使用暴露了缺口：插件能判断「这包有问题」，却不能验证「修完之后能跑」。
`preflight → 修 → 崩了 → diagnose` 这条链缺最后一环，用户仍要回终端自己拼命令。

同时 core 已经有 19 个子命令，`launch` 早就是「只打印命令，不启动」——它不产生任何
副作用，与 `run` 是两件事。把它们放在同一个黑名单里，是拿最危险的那个决定最安全的那个。

## Decision

**按副作用分档，不按命令名字分档。**

| 档 | 判据 | 工具 |
|---|---|---|
| 零风险 | 不写盘、不启动进程、不下载 | preflight / diagnose / verify / logs / update_check / **launch** / **java** / **accounts** |
| 可逆写 | 只写 `root` 内、删了能重来 | deploy / install / **setup** / **assets** / **loader** / **config** / **java_install** |
| 不暴露 | 长驻进程或身份 | `run` / `login` |

三条具体结论：

1. **`launch` 进零风险档。** 它只生成命令行。工具描述第一句是否定式
   （「生成启动命令，不会启动游戏」），返回值带 `started: false`——因为名字里的
   `launch` 会让模型误以为游戏已经在跑。
2. **`launch` 默认走离线。** 这是与 CLI 的刻意分歧：CLI 缺省用「上次登录的账号」，
   插件缺省不读账号存档。理由是工具返回值会进模型上下文与聊天记录，而
   `--accessToken` 就在启动命令里。
3. **CLI 的脱敏与工具返回值不共享路径。** ADR-0040 把脱敏放在「产出文本的那一处」，
   对 CLI 是 `renderLaunch` 打印的字符串；对工具，产出是 JSON 返回值。`plan.args`
   是数组，`--accessToken` 与它的值是两个干净的元素——不显式调用 `redactArgs`，
   令牌会原样进入模型上下文。因此 `buildLaunchResponse` 是唯一出口，
   `test/launch-token.test.ts` 用假令牌钉住它。

`run` 与 `login` 仍不暴露：`run` 会拉起一个跑几小时的子进程并占用玩家身份，
`login` 只有在 `run` 存在时才有意义。

## Consequences

**Positive**

- 启动链闭环：`preflight → deploy → launch → 人自己跑 → diagnose`。
- 零风险档从 5 个变 8 个，新增的三个都不写盘，默认注册的代价为零。
- 「AI 写个启动脚本」这个需求不需要新代码——`launch` 就是它。

**Negative / 代价**

- 工具总数 7 → 15，模型的选择成本上升。description 必须写准，
  尤其 `launch` 与 `setup`/`loader` 的先后关系。
- `blockpilot_loader` 把 CLI 的四个加载器子命令合成一个工具（`kind` 分派），
  两边语义不再一一对应，README 必须写明。
- 在线模式的命令是打码的，拿到手跑不了。这是有意的：要真令牌请回 CLI。
- 扩了 core 的公共面（`selectJava` / `resolveAccount` / `loadStore` / `authStorePath` /
  `redactArgs` / `redactSecrets` / `createVanillaSetup` / `createAssetsSetup` /
  `createLaunchPlan` / `createJavaInstall` / `createJavaScan` 等），按 ADR-0054
  走 core 0.4.0。这些导出是插件能复用 core 的唯一途径——在插件里重写一遍
  java 选择与身份解析，正是 `cli/use-cases/java.ts` 注释里要防的「策略漂移」。
