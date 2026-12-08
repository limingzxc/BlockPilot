# Changelog

## 0.2.1 (2026-12-08)

- 启动命令按 PowerShell / POSIX sh 保护参数并先进入实例目录，支持含空格、引号和特殊字符的路径。
- `blockpilot_launch` 采用实例保存的 Java 路径，显式 `java` 参数仍优先。
- `blockpilot_deploy.packPath` 支持 Modrinth slug，复用 core 的下载、哈希和镜像逻辑。
  slug 预演只查询包元数据；下载放进后台 job，可取消。
- 修复 create / java_install 预演写盘；依赖 core `~0.4.1`，包含下载失败汇总、
  克隆原生库、限时启动崩溃判定与 Windows 凭据编码修复。
- 市场索引已登记 `0.2.1` 的真实 npm 发布时间，并补齐已发布的 `0.2.0`。

## 0.2.0 (2026-12-01)

按副作用重新分档（ADR-0055）：零风险档 5 → 10，写档 2 → 9。工具总数 7 → 19。

**新增零风险工具（默认注册）**

- `blockpilot_launch`：生成启动命令，**不启动游戏**。默认离线模式，命令可直接复制执行；
  显式传 `account` 时解析正版身份，输出里的 `--accessToken` 替换成 `***`。
  返回值带 `started: false`。
- `blockpilot_java`：列本机可用 Java；给 `gameVersion` 时附上需要的大版本。
- `blockpilot_accounts`：列已保存账号的名字与过期时间，**不含任何令牌**。
- `blockpilot_instances`：列根目录下的全部实例：版本、加载器、模组数、清单状态。
- `blockpilot_mods`：列实例 `mods/` 里的模组，分启用与已禁用两组。

**新增写工具（`allowWrite: true` 才注册）**

- `blockpilot_setup`：装原版（client jar / libraries / natives）。
- `blockpilot_assets`：下载 assets 对象。
- `blockpilot_loader`：用 `kind` 合并 CLI 的 fabric / quilt / forge / neoforge 四个子命令。
- `blockpilot_config`：查看或修改实例内存 / Java / JVM 参数；不传修改参数时只读。
- `blockpilot_java_install`：从 Adoptium 下载 JRE。
- `blockpilot_create`：新建实例（原版 + 加载器）；`dryRun` 只返回计划。
- `blockpilot_mod_toggle`：启用 / 禁用模组，只改名加 `.disabled`，可回滚。

**不暴露**

- `run`（长驻进程、占用玩家身份）与 `login`（只在 run 存在时才有意义）仍不注册。
- `delete`（删实例目录不可回滚）按禁区清单不注册，CLI 里也要 `--yes`。

**依赖**

- `blockpilot` 需要 `~0.4.0`：core 补导出了 `selectJava` / `resolveAccount` /
  `loadStore` / `authStorePath` / `redactArgs` / `redactSecrets` /
  `createVanillaSetup` / `createAssetsSetup` / `createLaunchPlan` /
  `createJavaInstall` / `createJavaScan` 等，供插件复用而不是各自重写；
  实例管理与启停另加了 `listInstances` / `instancesDir` / `scanModsDir` /
  `setModsEnabled` / `createInstance` / `assertInstanceFree`。

## 0.1.2 (2026-12-01)

- 声明 `dsh.catalog`（分类 `tool`、中英摘要、能力清单），商店卡片不再从 npm
  description 推断分类与文案。
- 包内加入 `icon.svg` 并在 `files` 里声明，商店卡片显示自己的图标。
- 新增守卫：目录元数据字段边界、图标大小、工具名与 README 三处一致、市场索引与清单一致。
- 无行为变更。

## 0.1.1 (2026-12-01)

- 放宽 peer 范围，覆盖 DSH 0.2.2 与 0.2.3 两条线：`engines.dsh` /
  `dsh-llm` / `dsh-tools` 用 `>=0.2.2-0 <0.3.0 || >=0.2.3-0 <0.3.0-0`；
  `cordis` 允许 `>=4.0.0-0 <5 || >=4.2.0-0 <5`；`schemastery` 允许
  `>=3.19.0-0 <4 || >=3.20.0-0 <4`。`-0` 下界是社区规范要求的写法：
  裸 `>=0.2.2` 不包含 `0.2.2-rc.5`。
- 清单补齐 `repository` / `homepage` / `bugs` / `keywords` / `author`，并声明
  `dsh.capabilities`（tools:register / network:egress / fs:read / fs:write /
  subprocess）与空 `dsh.labels`；`engines.node` 对齐 DSH 0.2.2 线的 `>=24.9.0`。
- 两条线都已实测：`dsh plugin add` 从 tarball 装进干净 profile，`--dump-config`
  出现插件层。
- 无行为变更。

## 0.1.0 (2026-11-25)

首个公开版本（beta）。

- 只读工具：`blockpilot_preflight`、`blockpilot_diagnose`、`blockpilot_verify`、`blockpilot_logs`、`blockpilot_update_check`。
- 写工具：`blockpilot_deploy`、`blockpilot_install`；默认不注册，`allowWrite: true` 才启用。
- 写操作走 `tools/pre-execute` 的 `ask` 审批；deploy / install 支持 `dryRun`。
- deploy / install 后台优先：有 `dsh-jobs-local` 时返回 jobId，没有时前台执行。
- 修复：后台 job 的 owner 误传 Agent 对象，DSH 报 `session "[object Object]" has no live agent`；改为传会话 id。
- 修复：后台 job 的 `done` 未返回 `JobOutcome`，导致 `job_output` 报 `value is not lossless JSON`；成功、失败、取消现在都返回标准 outcome。
- 兼容 DSH `0.2.2-rc.5`（桌面端 44.7.0 自带运行时）；`engines.dsh` 与 peer 下限放宽到 `>=0.2.2-rc.5`，已用桌面端运行时实测预检与后台安装。
- 读路径可选 `allowedRoots` 收紧；`diagnose` 只接受 `.log` / `.txt`，单文件 ≤ 20 MB。
- 永不注册 `run` / `login` / `accounts`。

