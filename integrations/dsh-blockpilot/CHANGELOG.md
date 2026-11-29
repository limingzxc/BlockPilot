# Changelog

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
