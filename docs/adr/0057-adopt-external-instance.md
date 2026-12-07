# 0057. 接管已有实例：读 `versions/`，不搬文件

- **Status**: Accepted
- **Date**: 2026-12-07
- **Deciders**: @liming
- **Related**: ADR-0008（实例身份用 mmc-pack.json）、ADR-0055（核心边界）、issue #23 / #24

## Context

`preflight` 接受任意目录，`launch` / `run` 却只认 `<root>/instances/<instance>` 下的实例：
第一个位置参数是**版本 id**，实例目录由 `--instance` 派生。于是用户手上那份能跑的
1.8.9 + Forge + OptiFine 的 HMCL 目录，`preflight` 扫得出模组数，**却没有任何办法用它启动**。

两个具体障碍：

1. **身份只认 `mmc-pack.json`。** 官方启动器与 HMCL 都不写这个文件，它们只留
   `versions/<id>/<id>.json`。`readInstanceIdentity` 读不到标记就返回空身份，`gameVersion`
   停在 `unknown`，落到 `UNKNOWN_GAME_VERSION`——而这个 Finding 的 hint 说的是
   「否则需要显式指定」，CLI 里并没有那个参数。
2. **磁盘布局是单一的。** `Layout` 假设 `libraries` / `assets` / `versions` 都在 `<root>` 下
   共享。用户那份目录里，这三样就在它自己里面。要让现有链路（`preflight` / `config` /
   `verify` / `launch` / `run`）用起来，只有两条路：把几 GB 复制进 `<root>`，或者承认
   第二种布局。

## Decision

### 1. 身份探测增加 `versions/` 回退

`readInstanceIdentity` 先读 `mmc-pack.json`；没有（或没有 `net.minecraft` 组件）时扫
`<实例>/versions/<id>/<id>.json`，也接受目标是 `.minecraft` 父目录的形状
（`<dir>/.minecraft/versions`）。

- `gameVersion` 取 `inheritsFrom ?? id`——目录名里的 `-forge1.8.9-…` 后缀不是版本号。
- Loader 认 `libraries` 里的 maven 坐标（`net.minecraftforge:forge`、`net.fabricmc:fabric-loader`
  等），认不出再看版本 id 的后缀；版本拿不到就写 `unknown`，不猜。
- 多个版本时**先看有没有加载器，再比 JSON 的 mtime**：这类目录里真正会被玩的是带加载器
  的那个，原版那份通常只是它的 `inheritsFrom`。

这一层只读 JSON、不解 jar。`instance/list.ts` 也走这条路径，多读几个 58 KB 的 JSON
比解一个 jar 便宜得多（列表曾经为了 635ms/46 模组专门避开解 jar）。

`preflight --game-version <mc>` 是这条路的出口：认不出、或认错了，用户说的算。
`UNKNOWN_GAME_VERSION` 的 hint 直接指向它。

### 2. `Layout` 增加 adopted 变体，`launch` / `run` 加 `--dir`

`resolveAdoptedLayout(root, gameDir)` 与 `resolveLayout` 的差别只有「共享资源在哪」：

| 字段 | `resolveLayout` | `resolveAdoptedLayout` |
|---|---|---|
| `gameDir` | `<root>/instances/<id>` | 用户给的目录 |
| `libraries` / `assets` / `versions` | `<root>/…` | `<gameDir>/…` |
| `root` | 数据根 | **仍是** BlockPilot 的数据根 |

`root` 不变是有意的：账号存档、下载缓存、自动装的 Java 都在那儿，不该写进用户的游戏目录。

`launch --dir <目录>` / `run --dir <目录>` 走这个变体，版本 id 可以省略——从目录里按上面
的规则挑一个。选择逻辑放在 `cli/use-cases/launch-target.ts`：两条命令只差「打印」与
「真的启动」，选目标必须同一处，否则加了一个参数就会漏一边。

natives 的落点靠探测（`natives-<platform>[-<arch>]` / `natives`）：官方启动器与 HMCL 解压
位置不同，探测不到就退回官方布局的路径——它只进 `-Djava.library.path`，不存在也只是
加载不到原生库，不会写坏别的东西。

### 3. 版本 JSON 解析修两个坑

- **`installer` 分类器**：`optifine:OptiFine:…:installer` 的真实 jar 是同目录的**无分类器**
  文件，installer 那个解不出 `optifine.OptiFineForgeTweaker`。classpath 里优先用无分类器的。
- **纯 natives 条目**：`lwjgl-platform` / `jinput-platform` / `twitch-*-platform` 坐标里就没有
  普通 jar；只有 classifiers 的条目同理。以前按 maven 坐标拼出 4 个不存在的路径，报成
  「文件缺失」，看起来像环境坏了。

## Consequences

- 用户从官方启动器 / HMCL 迁过来，第一条 `preflight` 就能给出确定的版本与加载器；
  `launch --dir` / `run --dir` 直接出命令，不复制任何文件。
- **`config` / `verify` / `update` 仍只认 `<root>/instances/`**：它们依赖 `.blockpilot/lock.json`
  与实例配置，接管目录里没有这些，硬接进来会让「没找到」和「没装好」混在一起。
  要长期管理，仍然用 `deploy` / `create` 建一个 BlockPilot 实例。
- 目录里有多份不同 MC 版本时，选出来的那个是**启发式**结果（带加载器优先）。命令行会打印
  选中的版本 id，用户看得见；不对就显式给位置参数。
- `resolveLayout` 的语义没变，现有实例、测试与 `<root>` 布局一律不受影响。
