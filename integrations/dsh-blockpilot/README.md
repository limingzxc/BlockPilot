# dsh-blockpilot

BlockPilot 的 DeepSeek Harness（DSH）适配层：把 Minecraft 整合包的预检、崩溃诊断、实例校验、部署、补装与启动命令生成暴露成 DSH 工具。

[![npm](https://img.shields.io/npm/v/dsh-blockpilot?logo=npm&color=cb3837)](https://www.npmjs.com/package/dsh-blockpilot)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

当前源码 `0.2.1`（beta，待发布）。十个只读工具默认注册；九个写工具默认不注册，需要 `allowWrite` 且走审批。peer 覆盖 DSH `0.2.2` 与 `0.2.3` 两条线，历史运行时验证与当前回归证据见 `docs/agents/dsh-plugin-plan.md`。

**`run` 和 `login` 不暴露。** 启动游戏和正版登录留在 CLI 与启动器那边：插件负责「诊断 + 验证能跑」，`blockpilot_launch` 只生成命令，不替你按回车。

## 安装

需要 Node 24+ 和已安装的 DSH。

```bash
# 从 npm 安装发布版
dsh plugin add dsh-blockpilot

# 从本地 checkout 安装（开发期）
dsh plugin --profile blockpilot-dev add ./integrations/dsh-blockpilot

# 桌面端：装进 desktop profile，再到「插件 → 已安装」确认启用
dsh plugin --profile desktop add dsh-blockpilot
```

## 配置

配置写在 `cordis.patch.yml`：

```yaml
- insert:
    - id: blockpilot
      name: dsh-blockpilot
      config:
        root: D:/mc
        instance: default
        allowWrite: false
```

所有字段都有默认值；`root` 默认是平台数据目录下的 `BlockPilot`。

| 字段 | 默认 | 说明 |
|---|---|---|
| `root` | `defaultRoot()` | 游戏根目录；写操作只允许在这里 |
| `instance` | `default` | 默认实例名 |
| `china` | `false` | 镜像优先 |
| `allowCfMirror` | `true` | CurseForge 镜像回落 |
| `allowWrite` | `false` | 是否注册全部写工具（安装、配置、Java） |
| `writeApproval` | `always` | 写工具是否走审批 |
| `java` | 未设置 | Forge / NeoForge installer 用 |
| `proxy` | 未设置 | deploy / installer 代理 |
| `concurrency` | `4` | 下载并发 |
| `maxFindings` | `50` | 预检渲染上限 |
| `allowedRoots` | 未设置 | 读工具的可选收紧 |
| `background` | `true` | 有 jobs 时后台跑长任务 |

## 工具

只读，默认注册：

- `blockpilot_preflight`：检查整合包或实例目录能否运行。
- `blockpilot_diagnose`：读崩溃日志，判断根因并尽量指认模组。
- `blockpilot_verify`：按 `lock.json` 核对已装文件。
- `blockpilot_logs`：列出实例日志。
- `blockpilot_update_check`：检查模组更新，不应用。
- `blockpilot_launch`：生成启动命令，**不会启动游戏**。默认离线，令牌不进返回值。
- `blockpilot_java`：列出本机可用的 Java，不下载。
- `blockpilot_accounts`：列出已保存的账号名，不含任何令牌。
- `blockpilot_instances`：列出根目录下的全部实例：版本、加载器、模组数、清单状态。
- `blockpilot_mods`：列出实例 `mods/` 里的模组，分启用与已禁用两组。

写工具，`allowWrite: true` 才注册：

- `blockpilot_deploy`：安装本地整合包或 Modrinth slug；`dryRun` 不下载、不写盘，正式执行走后台 job。
- `blockpilot_install`：补装缺失依赖；`dryRun` 只返回计划，正式执行走后台 job。
- `blockpilot_setup`：装原版（client jar / libraries / natives）。
- `blockpilot_assets`：下载 assets 对象，约 600 MB。
- `blockpilot_loader`：装 fabric / quilt / forge / neoforge，`kind` 区分。
- `blockpilot_config`：改实例内存 / Java / JVM 参数；不传修改参数时只读。
- `blockpilot_java_install`：从 Adoptium 下 JRE 到 `<root>/java`。
- `blockpilot_create`：新建实例（原版 + 加载器）；`dryRun` 只返回计划。
- `blockpilot_mod_toggle`：启用 / 禁用模组，只改名加 `.disabled`，可回滚。

`run` / `login` / `delete` 永不注册。`blockpilot_launch` 只生成命令；真启动请把命令贴进终端，或直接用 CLI 的 `blockpilot run`。

`blockpilot_deploy` 沿用 `packPath` 参数名，值可以是本地 `.mrpack` / `.zip` 路径，
也可以是 `fabulously-optimized` 等 Modrinth slug。slug 预演只查询包版本、文件大小与哈希；
不下载包，因此不返回包内文件的完整安装清单。正式执行才下载并校验包，继续部署。
首次安装还需 `blockpilot_assets` 补齐资源、`blockpilot_java_install` 安装合适的 Java，
直到 `blockpilot_launch` 的 `missing` 为空且 assets 检查通过，再执行启动命令。

## 启动命令与令牌

`blockpilot_launch` 默认走**离线**模式：生成的命令完整可跑，且不含任何令牌，可以直接复制到终端。

Windows 默认生成 PowerShell 命令，Linux / macOS 默认生成 POSIX sh 命令；可用 `shell`
参数指定 `powershell` 或 `posix`。命令会先切换到实例目录，并保护含空格与特殊字符的路径。
Java 的优先级为本次 `java` 参数 → 实例配置的 `javaPath` → 自动选择。

显式传 `account` 时才解析正版身份，此时命令里的 `--accessToken` 会被替换成 `***`——结构看得懂，但跑不了。要真实令牌请回 CLI：

```bash
blockpilot launch <version> --raw
```

这条边界是刻意的：工具返回值会进模型上下文和聊天记录，而 CLI 的脱敏发生在终端展示层，两者不共享路径。

## 兼容矩阵

| blockpilot | dsh-blockpilot | DSH |
|---|---|---|
| 0.4.x | 0.2.x | 0.2.x |

插件依赖 `blockpilot ~0.4.1`，DSH 依赖 `>=0.2.2-0 <0.3.0 || >=0.2.3-0 <0.3.0-0`。DSH 升到 0.3 时，插件开 0.3.0。

## 故障排查

- **看不到写工具**：正常。写工具默认不注册，先把 `allowWrite` 设为 `true`。
- **`NEED_JAVA`**：Forge / NeoForge 需要 Java 跑 installer；在配置里给 `java`，或先跑 `blockpilot_java_install`。
- **`WRITE_DISABLED`**：工具注册了但配置里 `allowWrite` 不是 `true`；两者要一致。
- **`LOCK_NOT_FOUND`**：实例还没通过 `deploy` 装过，没有 `.blockpilot/lock.json`；`verify` / `update_check` 只对 deploy 出来的实例有效。
- **`verdict=unknown`**：有模组没能校验，不等于 ok；不要说「没问题」。
- **`blockpilot_launch` 返回的 `missing` 非空**：文件没装齐，先 `setup` / `deploy`，别急着执行命令。
- **deploy 直接前台跑、没有 jobId**：profile 里没有 `dsh-jobs-local` / `dsh-tool-jobs`；装上就走后台，否则自动降级。
- **日志被拒绝**：`blockpilot_diagnose` 只收 `.log` / `.txt`，单文件 ≤ 20 MB；显式传的 `modsDir` 也必须在 `allowedRoots` 内。

## 开发

```bash
# 先构建 core
npm run build

cd integrations/dsh-blockpilot
npm install
npm run build
npm test
```

开发期 `package.json` 里 `blockpilot` 用 `file:../..`；发布前改回 `~0.4.1`。

## 许可

MIT，见 `LICENSE`。
