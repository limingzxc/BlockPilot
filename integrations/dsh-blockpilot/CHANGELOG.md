# Changelog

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
