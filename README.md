<div align="center">

# BlockPilot

命令行的 Minecraft 启动器内核：安装整合包、检查兼容性、启动游戏、把崩溃归因到模组。

[![npm](https://img.shields.io/npm/v/blockpilot?logo=npm&color=cb3837)](https://www.npmjs.com/package/blockpilot)
[![CI](https://github.com/limingzxc/BlockPilot/actions/workflows/ci.yml/badge.svg)](https://github.com/limingzxc/BlockPilot/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/Node-%E2%89%A522.19-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Status](https://img.shields.io/badge/status-alpha-orange)](#状态)

[安装](#安装) · [用法](#用法) · [命令](#命令) · [程序接口](#程序接口) · [状态](#状态) · [开发](#开发)

</div>

没有图形界面，所有操作是一条命令。

定位是参考实现：定义「装、查、跑、诊」四类操作的接口与分层，不追求功能数量。

- **安装**：`.mrpack` 与 CurseForge `.zip`，版本与加载器取自包内声明
- **预检**：依赖、Java、assets、版本兼容，只说有证据的结论
- **诊断**：把崩溃栈归因到具体模组，附证据来源
- **集成**：`--json` 结构化输出，MCP 暴露三个只读工具

## 安装

一句话交给 agent：把技能地址发过去，说「按这个装 BlockPilot」。

```text
按 https://github.com/limingzxc/BlockPilot/blob/main/skills/blockpilot-install/SKILL.md 安装 BlockPilot
```

技能负责 Node 版本校验、询问数据存放位置、`npm install -g`（失败转源码构建）、`--help` 自检，并把日常操作技能 `blockpilot-modpack` 放进客户端技能目录。

手动安装需要 Node 22.19+（`undici` 8 的 engines 要求）。

```bash
npm install -g blockpilot
blockpilot --help   # 自检，退出码 0 即可用
```

数据目录默认 `%APPDATA%\BlockPilot`，macOS 为 `~/Library/Application Support/BlockPilot`，Linux 为 `~/.local/share/blockpilot`。`--root` 指定一次，实例、资源与 Java 都装在这个根下。

从源码构建见 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 技能的安装位置

`skills/` 下两个技能都随仓库与 npm 包分发：

- `blockpilot-install`：安装流程（上面「一句话交给 agent」指向的就是它）
- `blockpilot-modpack`：日常操作的「需求 → 命令」映射，防止 AI 自己写脚本下载 jar

**每个客户端读技能的目录都不一样，且会变**，所以这里不写死路径——安装技能会先探测已知位置，探测不到就问你。已知的两例仅供参考：

| 客户端 | 目录 | 级别 |
|---|---|---|
| WorkBuddy | `~/.workbuddy-ai/skills/`（旧版 `~/.workbuddy/skills/`） | 用户级 |
| Trae | `.trae/skills/` | 项目级 |

复制的是整个目录（含 `SKILL.md`）。客户端不支持技能时不用硬塞，改在项目根目录写规则即可，见下一节。

## 用法

装一个整合包并启动。版本 id 取自 `deploy` 输出：

```bash
blockpilot deploy ~/Downloads/Fabulously.Optimized.mrpack --root D:/mc --instance fo
blockpilot run fabric-loader-0.19.3-1.21.1 --root D:/mc --instance fo
```

`deploy` 接受本地 `.mrpack` 与 CurseForge `.zip`，也可以直接给 Modrinth 项目 slug：

```bash
blockpilot deploy fabulously-optimized --root D:/mc
```

加载器按包内声明选择，1.6.4 / 1.7.10 / 1.12.2 使用 Legacy Fabric。首次下载约 150 MB，重复执行跳过已有文件；下载中断会保留 `.part`，重跑同一条命令从断点续传（源支持 Range 时）。CurseForge 的 `.zip` 不需要 API key，清单经 MCIM 镜像解析。

安装前查兼容性。第二条命令读已装实例，不联网：

```bash
blockpilot preflight ~/Downloads/MyPack.mrpack
blockpilot preflight D:/mc/instances/fo
```

依赖可能已被模组内置（jar-in-jar），这类只报 WARN，不判 BLOCKED。确认缺失后再生成补装计划：

```bash
blockpilot install ~/Downloads/MyPack.mrpack --mods-dir D:/mc/instances/fo/mods
```

每项带 `confidence`：`unverified` 表示包内未见但可能已内置，默认不装，`--include-unverified` 覆盖。

1.19 及以后必须安装 assets，缺了崩在标题画面：

```bash
blockpilot assets 1.21.1 --root D:/mc
```

崩溃归因：

```bash
blockpilot diag --root D:/mc
```

输出根因、异常位置与候选模组，按证据强度排序。无法归因时明确说明，不猜测模组名。历史日志用 `blockpilot logs`。

## 命令

| 命令 | 用途 |
|---|---|
| `deploy <包\|slug>` | 安装整合包：本地 `.mrpack` / CF zip，或 Modrinth 项目 slug |
| `create <mc>` | 新建实例：装原版 + 加载器（`--loader`，缺省原版） |
| `instances` | 列出实例：版本、加载器、模组数、上次部署是否完整 |
| `verify` | 按 `.blockpilot/lock.json` 核对已装文件：缺失与哈希不符 |
| `update` | 按 lock 检查/应用模组更新；`--loader` 升级加载器 |
| `config` | 查看/修改实例默认内存、Java、JVM 参数 |
| `mods` | 列出模组；`mods enable` / `mods disable <name...>` 启停 |
| `delete <实例>` | 删除实例目录；必须 `--yes`，不进 MCP / DSH |
| `clone <from> <to>` | 复制一个实例；跳过 saves / logs / crash-reports / natives |
| `run <版本 id>` | 启动游戏 |
| `launch <版本 id>` | 只打印启动命令 |
| `preflight <包或目录>` | 检查能否运行 |
| `install <包>` | 生成并执行补装计划 |
| `setup <mc>` | 安装原版 |
| `assets <mc>` | 安装资源 |
| `java [install <主版本>]` | 查看 · 安装 Java |
| `fabric <mc>` | 安装 Fabric / Legacy Fabric |
| `quilt <mc>` | 安装 Quilt |
| `forge <mc>` | 安装 Forge |
| `neoforge <mc>` | 安装 NeoForge |
| `login` | Microsoft 账号登录 |
| `accounts` | 列出已保存的账号 |
| `logs` | 列出会话日志 |
| `diag` | 崩溃归因 |

完整参数与默认值见 `blockpilot --help`。常用开关：`--root`、`--china`（镜像优先，失败回退官方源）、`--proxy`、`--memory`（MB，512–65536）。

`deploy` 另有 `--allow-host`（放行清单里的额外下载域名）与 `--overwrite-overrides`（重跑时覆盖改过的配置，默认跳过）。

## 登录

单人与离线整合包无需登录。进入正版服务器需要 Microsoft 账号：

```bash
blockpilot login --root D:/mc
```

终端给出一个网址和一个短码，在浏览器里输入即可。密码只提交给微软的页面，不经过启动器。之后 `run` 默认使用该账号，令牌过期自动续；只有 `refresh_token` 失效（改密码、被撤销、90 天未用）才需要重登。

内置 BlockPilot 自己的 Azure 应用 id（公共客户端，无密钥），不需要自行注册应用。

第三方应用访问 Java 版游戏服务 API 需要 Mojang 人工审核并入白名单。审核通过前 `login` 停在最后一跳，报 `MC_APP_NOT_ALLOWLISTED` 并给出申请入口。这不是账号问题，重试无用。

<details>
<summary>换用自己的 Azure 应用</summary>

1. [portal.azure.com](https://portal.azure.com) → 应用注册 → 账户类型「所有 Microsoft 账户」
2. 身份验证 → 允许公共客户端流
3. API 权限 → 委托权限 `XboxLive.signin`
4. `blockpilot login --client-id <id>`，或 `export BLOCKPILOT_CLIENT_ID=<id>`

不要复用官方启动器或其他启动器的应用 id：那是冒充。见 ADR-0039。

</details>

## 程序接口

`preflight --json` 与 `diag --json` 输出结构化结果。

退出码：`0` 通过（含未验证）、`1` 参数或环境错误、`2` 判定有问题。

`install` 只对安装负责：`0` 无需补装或全部成功，`2` 有文件失败。预检结论不进入退出码，需要按判定分流时读 `preflight --json`。

MCP 提供三个只读工具 `preflight_modpack`、`diagnose_crash`、`list_instances`。写盘与启动不暴露：MCP 没有审批机制，装错能删、用你的账号启动一次撤不回来。需要写操作的 AI 宿主用 DSH 插件，那里有 `allowWrite` 与逐次审批。

```json
{
  "mcpServers": {
    "blockpilot": {
      "command": "node",
      "args": ["<npm root -g>/blockpilot/dist/mcp/server.js"],
      "env": { "BLOCKPILOT_ALLOWED_ROOTS": "D:\\Games" }
    }
  }
}
```

`diagnose_crash` 只读 `.log` / `.txt`，单份上限 20 MB。`BLOCKPILOT_ALLOWED_ROOTS` 把可读目录限定在指定根下（多个用系统路径分隔符），不设则只保留扩展名与大小边界。源码方式把路径换成仓库里的 `dist/mcp/server.js`。

也可以作为库使用，导出的接口覆盖 Operation、事件、布局、错误与内容源契约：

```ts
import { createPreflight, Op, resolveLayout } from 'blockpilot'
```

## 让 AI 直接用它

MCP 只有三个只读工具，装包、启停、新建这些写操作要走 CLI。但 AI 默认行为是「自己能写就自己写」——它会去写一段 node 脚本下载 jar、拼 java 命令，而不是调用 `blockpilot`。自研版本漏掉哈希校验、镜像回退、重定向白名单，最后崩在几百行日志之后。

约束要放在**AI 真正工作的地方**，也就是你那个整合包项目的根目录。把下面这段贴进 `AGENTS.md`（CodeBuddy / Codex / Trae / Cline 读它）、`CLAUDE.md`（Claude Code）、或 `.cursor/rules`：

```md
## Minecraft 操作

装整合包、装加载器、下载 jar/assets、解析 mrpack、拼启动命令、查崩溃、核对已装文件，
一律调用 `blockpilot` CLI，不要写脚本重新实现。

- 装包：`blockpilot deploy <包或slug> --root <root> --instance <名字>`
- 新建实例：`blockpilot create <mc> --loader <fabric|forge|quilt|neoforge> --instance <名字> --root <root>`
- 看实例：`blockpilot instances --root <root> --json`
- 能不能跑：`blockpilot preflight <包或实例目录>`
- 崩了：`blockpilot diag <日志> --json`
- 启停模组：`blockpilot mods disable <文件名> --instance <名字> --root <root>`

不确定用哪条先跑 `blockpilot --help`。命令都支持 `--json`，解析 JSON 不要抓屏。
```

支持技能的客户端（WorkBuddy、Trae 等）可以用更省事的方式：把 `skills/blockpilot-modpack/` 复制进客户端技能目录，之后提到「整合包」「崩溃日志」会自动命中，不需要每次贴规则。目录因客户端而异，见上一节。

三条经验，来自实际踩坑：

- **`blockpilot` 必须在 PATH 里**。AI 跑一次 `blockpilot --help` 失败，就会转头自己写脚本——这是最常见的诱因。
- **规则写在项目里，不写在全局**。全局规则容易被更具体的项目指令覆盖，而且换个项目就失效。
- **规则里给的是「需求 → 命令」映射，不是「请使用 blockpilot」**。模型按映射走，比按意愿走可靠得多。

## DSH 插件（可选）

`integrations/dsh-blockpilot` 是 DeepSeek Harness 的可选适配层，把预检、崩溃诊断、实例校验、日志、更新检查、实例列表、模组列表、部署、补装与新建实例暴露成 DSH 工具。需要工具级审批、后台任务，或宿主没有 shell 时才用；普通 CLI 与 MCP 不需要它。

```bash
dsh plugin --profile blockpilot-dev add ./integrations/dsh-blockpilot   # 本地开发
dsh plugin add dsh-blockpilot                                           # 从 npm 安装
```

写工具（`deploy` / `install` / `create` / `mod_toggle` 等）默认不注册，需要 `allowWrite: true` 并走 DSH 审批；`run` / `login` / `delete` 永不注册。配置与工具清单见 [integrations/dsh-blockpilot/README.md](integrations/dsh-blockpilot/README.md)，里程碑见 [docs/agents/dsh-plugin-plan.md](docs/agents/dsh-plugin-plan.md)。

## 状态

- Linux / macOS 未做端到端验证：CI 跑测试，未在目标平台实际启动游戏
- 不自动选择「最合适的模组版本」：元数据没有版本范围，不猜测
- GUI 不在计划内

真实整合包与真实崩溃日志的实测记录在 [docs/testing/](docs/testing/)。

## 开发

```bash
npm test      # 单测，离线
npm run e2e   # 实测，默认 T0 + T1
```

| 目录 | 内容 |
|---|---|
| `src/` | CLI 与核心：deploy、preflight、install、run、diag |
| `skills/` | Agent 安装技能 |
| `integrations/` | DSH 插件适配层 |
| `docs/adr/` | 架构决策记录，一条决策一个文件 |
| `docs/testing/` | 真实整合包与崩溃日志的实测报告 |

规范见 [CONTRIBUTING.md](CONTRIBUTING.md)，术语见 [GLOSSARY.md](GLOSSARY.md)。

## 许可证

MIT，见 [LICENSE](LICENSE)。内置的 BMCLAPI、MCIM 镜像按其协议要求使用，下载结束后打印资源来源。
