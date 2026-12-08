# 0055. 核心边界：什么进 core，什么留给外壳

- **Status**: Accepted
- **Date**: 2026-12-01
- **Deciders**: @liming
- **Related**: ADR-0001（Operation）、ADR-0012（deploy 编排）、ADR-0041（lock 与 verify）、ADR-0050（消费循环）、ADR-0054（独立版本）

## Context

项目过了早期，功能请求开始往「启动器产品」漂：实例管理、模组启停、下载中心、皮肤、联机。
这五项的体量差三个数量级——`list` 是几十行，联机是一个新领域——但此前没有一条判据，
每次都要重新吵一遍「这个该不该进 core」。

现有约束把它们分成了两类：

- README 声明「参考实现：定义装查跑诊的接口与分层，不追求功能数量」「GUI 不在计划内」。
- `src/core/architecture.test.ts` 钉死：core 不 import 外层、不写 stdout、一切状态变化先成为 `OpEvent`。

也就是说，core 的形状已经能判断「能不能放」，缺的是「该不该放」。

## Decision

### 1. 定位

**内核 + 未来外壳双轨。** core 是唯一的领域实现，CLI / MCP / DSH 都是它的消费者；
GUI 外壳不是现在的计划，但位置要留（见第 5 条）。外壳立项之前，不建 `apps/`、不拆仓。

### 2. 判据

按顺序过三条，命中即止：

| # | 判据 | 说明 |
|---|---|---|
| A（硬门槛） | **能表达成一个 Operation** | 可取消（`signal`）、可观察（`OpEvent`）、不写 stdout、不持 UI 状态 |
| B（硬门槛） | **离线可判定、幂等、可回滚** | 失败能重来，重来不会更糟 |
| C（叙事） | 属于「装 / 查 / 跑 / 诊」 | 只用来写文档与命名，不单独决定归属 |

- 命中 A + B → 进 core。
- 命中 A 不命中 B（不可逆）→ 进 core，但打**禁区标记**，不暴露给 AI（见第 4 条）。
- A、B 都不中 → 留给外壳。

### 3. 五项判决

| 功能 | 判决 | 依据 |
|---|---|---|
| 实例管理 | **进 core**：`instances` / `create` / `clone` 正常，`delete` 打禁区 | 实例是 core 的领域对象；只有 `delete` 不可逆 |
| 模组启停 | **进 core** | 离线、幂等、可回滚；它就是实例状态，不进 core 反而要把判断散到四个消费点 |
| 下载中心 | **出 core**，只留「可续传」这一个机制 | 跨操作的队列/暂停/历史是外壳的会话状态；Range + `.part` 与 batch 同层，是纯机制 |
| 皮肤 | **出 core** | 走 Mojang profile API 的写操作，与 `login` 同类的账号写，不是「装查跑诊」 |
| 联机 | **出 core** | 服务器列表/端口/内网穿透/房间协议，另一个领域，与 core 没有共享不变量 |

### 4. 禁区清单

不可逆或不可回滚的操作，core 里可以有，但**不进 MCP、不进 DSH**，只留 CLI 且必须显式确认：

| 操作 | 理由 |
|---|---|
| `run` | 用你的账号启动一次游戏撤不回来 |
| `login` / 账号授权 | 同上 |
| `delete`（实例） | 删目录不可恢复 |

### 5. Consumer 与 GUI 预留

core 的消费者有四个，`gui` 是**预留位**，不是计划：

| Consumer | 状态 | 入口 |
|---|---|---|
| `cli` | 已有 | `src/cli/` |
| `mcp` | 已有 | `src/mcp/` |
| `dsh` | 已有 | `integrations/dsh-blockpilot/` |
| `gui` | **预留** | 未建 |

「预留」落成三条约束，不落成代码：

1. **公共面只有一个门**：GUI 与 DSH 一样按包名 import `blockpilot`，只认 `src/index.ts` 的导出，
   不许深路径。core 需要给 GUI 的东西，先成为公共导出，再被消费。
2. **事件是唯一数据源**：GUI 需要的进度、状态、结论都必须已经是领域事件；不为 UI 造事件。
   现在造不出来的，说明领域里还没有这个概念，先补领域。
3. **消费循环只有一份**：GUI 提供 `EventSink`，走 `consumeEvents`（ADR-0050），不写自己的 `for await`。
   渲染与退出码留在 GUI 内部——共享的是骨架，不是输出形态。

不预做的事：IPC 层、headless 服务模式、为 GUI 优化的批处理事件。这些都要等外壳真开工，
提前做就是按想象写接口。

### 6. 拆仓的未来约定

**只有同时满足两条才拆 monorepo**：

1. 出现第二个有独立发布节奏的消费者（外壳要独立发版，或独立 CI，或独立依赖树）；
2. core 的公共面已经稳定到「外壳可以只靠 `src/index.ts` 活着」。

在此之前：core 留仓库根，DSH 留 `integrations/`，不建 `apps/`。拆仓的成本是「移动文件」，
晚拆不会更贵；早拆的代价是给不存在的目录建骨架。

### 7. 落地顺序

`instances`（命令名对齐 `logs` / `accounts` 的复数名词约定）→ 模组启停 → `clone` →
`delete` → `create`。

理由：按「风险递增 + 依赖递增」排。`create` 是唯一会动到 setup 编排的一项，放最后，
前面四项的教训都能吸收。

## 落地记录（2026-12-01）

五项全部实现，两处与上面的草案不同，理由写在这里而不是留在代码里：

| 项 | 草案 | 实际 | 为什么改 |
|---|---|---|---|
| `clone` | 按 lock 重装 | 复制目录，跳过 `saves` / `logs` / `crash-reports` | 用户 clone 的动机是「配置调好了，想再试一套模组」；按 lock 重装会丢 overrides，正好违背动机。lock 里是相对路径，复制过去 `verify` 仍然有效。硬链接省空间留给以后——`config/` 是用户会改的，共享 inode 会让两个实例互相影响 |
| `create` | 抽 `instance/provision.ts`，deploy 与 create 共用 | 独立成 `core/create/`（L4），复用 `createVanillaSetup` / `createLoaderInstall` 两个 step | `DeployDeps` 是 deploy 自己的测试接缝，搬到共享模块会把接口面撑大，而 create 没有「包 → 任务 → overrides → 自检 → lock」这一段。ADR-0023：每个 seam 都要有真实调用方 |

2026-12-08 修订：`clone` 保留 `natives`。此前将它列为可重建产物而跳过，但启动流程不会自动
重建，真实克隆实例因此缺少 `lwjgl.dll`。同一 root 内复制使用同一台机器，保留原生库可使副本
直接启动；启动计划同时检查原生库是否在位。

顺带修掉一个 create 暴露出来的老 bug：**Forge / NeoForge 装完从不写 `mmc-pack.json` 的
加载器组件**（只有 profile 型加载器写过），于是 `forge 1.20.1` 之后实例仍被读成原版，
`preflight` 把所有模组判成 `LOADER_MISMATCH`。现在写身份放在 `createLoaderInstall` 的出口——
那是「把某个 Loader 装进 Instance」的唯一地方。

### 消费者接线

- **MCP**：只加 `list_instances`（只读）。写工具**不进 MCP**——那里没有审批机制，
  装错能删、用你的账号启动一次撤不回来。需要写操作的宿主走 DSH。
- **DSH**：只读加 `blockpilot_instances` / `blockpilot_mods`；写工具加
  `blockpilot_create` / `blockpilot_mod_toggle`，走 `allowWrite` + 逐次审批。
  `delete` 不注册（禁区）。
- **下载续传**：ADR-0056。这是判给 core 的「唯一一个下载机制」。

## Consequences

**Positive**

- 五个功能的归属一次判完，后续请求只需对照判据，不用重新论证。
- 「皮肤/联机出 core」有明确理由，不是「现在没空做」——将来也不会因为有空就漂回来。
- GUI 的预留是三条可检验的约束（公共导出、事件、消费循环），不是一句口号。

**Negative**

- 判据 A 依赖「Operation 化」这个前置：有些功能要先把形状想清楚才能判，会拖慢决策。
- 禁区清单靠消费者自觉：core 里 `delete` 存在，就总有人想给它开个 MCP 工具。靠测试钉。
- 模组启停要改 `verify` / `preflight` / `diag` / `update` 四处，比「只加一个命令」贵得多。

## Alternatives considered

| 方案 | 否决理由 |
|---|---|
| 五项全进 core | core 会同时长出队列、HTTP 客户端、渲染资源、网络协议四套东西，`core 不依赖外层` 的不变量名存实亡 |
| 现在就拆仓 + 建 `apps/desktop` | 没有外壳要放进去；拆出来的空目录只会让 CI 与发布配置先复杂一轮 |
| 五项全出 core，core 只留装查跑诊 | 实例管理是 core 的领域对象，出 core 会让每个消费者各写一份「扫 instances 目录」 |
| 皮肤/联机进 core 但标记 experimental | 「实验性」不是边界，只是拖延；三个月后没人记得为什么它在 core 里 |

## 验证

- 消费者清单：`src/cli/architecture.test.ts` 与 `src/index.test.ts` 保证 core 不 import 外层；
  DSH 的工具清单测试保证 `delete` / `run` / `login` 不注册。
- GUI 预留：`scripts/entry-smoke.mjs` 的必需导出清单是「公共面只有一处」的机器表达——
  新增能力必须同时出现在 `src/index.ts` 与这份清单里。
- 落地顺序在 issue 里逐条跟踪；每完成一项，`docs/agents/architecture-map.md` 的落点表同步更新。
