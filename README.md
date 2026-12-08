<div align="center">

# BlockPilot

命令行的 Minecraft 启动器内核：装整合包、查兼容性、启动游戏、把崩溃归因到模组。

[![npm](https://img.shields.io/npm/v/blockpilot?logo=npm&color=cb3837)](https://www.npmjs.com/package/blockpilot)
[![CI](https://github.com/limingzxc/BlockPilot/actions/workflows/ci.yml/badge.svg)](https://github.com/limingzxc/BlockPilot/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/Node-%E2%89%A522.19-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Status](https://img.shields.io/badge/status-alpha-orange)](#状态)

[简体中文](README.md) · [English](README.en.md)

[安装](#安装) · [快速上手](#快速上手) · [命令](#命令) · [登录](#登录) · [接入](#接入) · [状态](#状态) · [开发](#开发)

</div>

没有图形界面，面向 AI 与脚本调用，也可以直接在终端使用。BlockPilot 是参考实现：定义「装、查、跑、诊」四类操作的接口与分层，不追求功能数量。

- **装**：`.mrpack` 与 CurseForge `.zip`，版本与加载器取自包内声明
- **查**：依赖、Java、assets、版本兼容，只说有证据的结论
- **跑**：生成并执行启动命令，账号令牌自己管
- **诊**：把崩溃栈归因到具体模组，并附证据来源；定位不到时明确说明，不猜模组名

## 安装

把这句话发给 AI：

```text
按 https://github.com/limingzxc/BlockPilot/blob/main/skills/blockpilot-install/SKILL.md 安装 BlockPilot
```

<details>
<summary>手动安装</summary>

需要 Node 22.19+（`undici` 8 的 engines 要求）。

```bash
npm install -g blockpilot
blockpilot --help   # 退出码 0 即可用
```

数据目录默认 `%APPDATA%\BlockPilot`（macOS `~/Library/Application Support/BlockPilot`，Linux `~/.local/share/blockpilot`），`--root` 指定一次，实例、资源与 Java 都装在这个根下。

从源码构建见 [CONTRIBUTING.md](CONTRIBUTING.md)。

</details>

## 快速上手

安装并启用 `blockpilot-modpack` 技能后，可以把需求直接说给 AI；不使用 AI 时，运行「等价于」后面的命令。

**装整合包并启动**

```text
帮我安装 Fabulously Optimized 整合包
```

使用 AI 安装技能时，它会先问数据目录放哪，再执行安装。直接用 CLI 时，`--root` 不传就使用默认目录。等价于 `blockpilot deploy fabulously-optimized --root D:/mc --instance fo`，再 `blockpilot run --root D:/mc --instance fo`。

**装之前先确认能不能跑**

```text
这个包能装吗？~/Downloads/MyPack.mrpack
```

等价于 `blockpilot preflight ~/Downloads/MyPack.mrpack`。也可以查已装实例，不联网：`blockpilot preflight D:/mc/instances/fo`。

结论分四档：`ok` 能跑；`warn` 能跑但有风险；`blocked` 跑不了；`unknown` 有模组没查到、结论不可靠。`unknown` 不等于 `ok`。有些模组会把依赖直接打进自己的 jar 里，预检看不出来，这种情况只给警告，不判 `blocked`。

**缺东西，补装**

```text
帮我把 fo 实例缺的模组补上
```

等价于 `blockpilot install ~/Downloads/MyPack.mrpack --mods-dir D:/mc/instances/fo/mods`。清单里每项标了可信度，`unverified` 是「包里没写、但可能已内置」，默认不装；确定要装就加 `--include-unverified`。

**缺资源文件**

```text
帮我把 D:/mc 下 1.21.1 的资源文件装上
```

1.19 之后必须装 assets（约 600 MB），缺了会在标题画面崩溃。等价于 `blockpilot assets 1.21.1 --root D:/mc`。

**崩了**

```text
帮我看看 fo 实例为什么崩了
```

等价于 `blockpilot diag --root D:/mc`：读最近的日志，给出崩溃原因、出错的代码位置，以及最可疑的模组（按可疑程度排序）。定位不到时会直说，不会猜模组名。想翻更早的日志用 `blockpilot logs`。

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
| `clone <from> <to>` | 复制一个实例（含原生库）；跳过 saves / logs / crash-reports |
| `run [版本 id]` | 启动游戏；`--dir` 可直接接管已有的 `.minecraft`（官方启动器 / HMCL） |
| `launch [版本 id]` | 只打印启动命令；`--dir` 同上 |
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

完整参数与默认值见 `blockpilot --help`。常用开关：

| 开关 | 作用 |
|---|---|
| `--root` | 数据目录，实例、资源与 Java 都装在这个根下 |
| `--dir` | `launch` / `run` 直接接管一个已有实例目录，不搬文件 |
| `--china` | 优先用国内镜像，失败自动回退官方源 |
| `--proxy` | 走指定代理下载 |
| `--memory` | 启动内存，单位 MB（512–65536） |
| `-v, --version` | 打印版本号（裸版本号，便于脚本取用） |
| `--events` | 输出 NDJSON 事件流，供自动化消费；不混入人类文本 |

`deploy` 另有两个：`--allow-host` 允许从额外的域名下载（整合包写了不常见的主机时用），`--overwrite-overrides` 重装时覆盖你改过的配置文件（默认跳过，保留你的改动）。

## 登录

单人与离线整合包无需登录。进入正版服务器需要 Microsoft 账号：

```bash
blockpilot login --root D:/mc
```

终端给出一个网址和一个短码，在浏览器里输入即可。密码只提交给微软的页面，不经过启动器。之后 `run` 默认使用该账号，凭据过期会自动续期；只有凭据失效（改过密码、被撤销、或 90 天没用过）才需要重新登录。

BlockPilot 自带一个微软应用身份，你不用去 Azure 注册任何东西。

微软要求第三方启动器先通过 Mojang 审核，才能登录正版账号。审核通过之前，`login` 会在最后一步停下，报 `MC_APP_NOT_ALLOWLISTED` 并给出申请入口。这不是账号或密码的问题，重试没有用。

<details>
<summary>换用自己的 Azure 应用</summary>

1. [portal.azure.com](https://portal.azure.com) → 应用注册 → 账户类型「所有 Microsoft 账户」
2. 身份验证 → 允许公共客户端流
3. API 权限 → 委托权限 `XboxLive.signin`
4. `blockpilot login --client-id <id>`，或 `export BLOCKPILOT_CLIENT_ID=<id>`

不要复用官方启动器或其他启动器的应用 id：那是冒充。见 ADR-0039。

</details>

## 接入

### MCP

三个只读工具：`preflight_modpack`、`diagnose_crash`、`list_instances`。写盘与启动不暴露：MCP 没有审批机制，这两类操作又无法撤销。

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

`diagnose_crash` 只能读 `.log` 与 `.txt`，单个文件不超过 20 MB。设了 `BLOCKPILOT_ALLOWED_ROOTS` 之后只能读该目录下的文件（多个目录用系统路径分隔符隔开）；不设则只限制扩展名和大小。源码方式把路径换成仓库里的 `dist/mcp/server.js`。

### DSH 插件（可选）

`integrations/dsh-blockpilot` 是给 DeepSeek Harness（DSH）用的插件，把预检、诊断、部署、新建实例这些能力做成 DSH 工具：10 个只读，9 个会写盘。

只有需要工具级审批、后台任务，或客户端跑不了命令行时才用它；普通 CLI 和 MCP 用不上。

```bash
dsh plugin add dsh-blockpilot                                           # 从 npm 安装
dsh plugin --profile blockpilot-dev add ./integrations/dsh-blockpilot   # 本地开发
```

会写盘的工具默认不开启，要在配置里开 `allowWrite` 并逐次审批；`run`、`login`、`delete` 永远不开放。工具清单见 [integrations/dsh-blockpilot/README.md](integrations/dsh-blockpilot/README.md)。

### 作为库

```ts
import { createPreflight, Op, resolveLayout } from 'blockpilot'
```

导出的是核心能力：预检、诊断、布局解析、错误类型与内容源接口。

## 程序接口

`preflight --json` 与 `diag --json` 输出结构化结果；`--events` 输出供自动化消费的 NDJSON 事件流。

退出码：`0` 通过（包括没能验证的模组）、`1` 参数或环境错误、`2` 判定有问题。

`install` 的退出码只反映安装结果：`0` 不用装或全部成功，`2` 有文件失败。预检的结论不计入退出码，想按结论分支就读 `preflight --json`。

## 状态

- Linux / macOS 未做端到端验证：CI 跑测试，未在目标平台实际启动游戏
- 不自动选择「最合适的模组版本」：元数据没有版本范围，不猜测
- GUI 不在计划内
- CLI 的人类可读输出目前以中文为主；英文 README 不代表运行时输出已翻译

真实整合包与真实崩溃日志的实测记录在 [docs/testing/](docs/testing/)。

## 开发

```bash
npm test      # 单测，离线
npm run e2e   # 实测，默认 T0 + T1
```

| 目录 | 内容 |
|---|---|
| `src/` | CLI 与核心：deploy、preflight、install、run、diag |
| `skills/` | Agent 技能：安装流程、日常操作映射 |
| `integrations/` | DSH 插件适配层 |
| `docs/adr/` | 架构决策记录，一条决策一个文件 |
| `docs/testing/` | 真实整合包与崩溃日志的实测报告 |

规范见 [CONTRIBUTING.md](CONTRIBUTING.md)，术语见 [GLOSSARY.md](GLOSSARY.md)。

## 许可证

MIT，见 [LICENSE](LICENSE)。内置的 BMCLAPI、MCIM 镜像按其协议要求使用，下载结束后打印资源来源。
