# Changelog

## 0.1.0 (2026-11-25)

首个公开版本（beta）。

- 只读工具：`blockpilot_preflight`、`blockpilot_diagnose`、`blockpilot_verify`、`blockpilot_logs`、`blockpilot_update_check`。
- 写工具：`blockpilot_deploy`、`blockpilot_install`；默认不注册，`allowWrite: true` 才启用。
- 写操作走 `tools/pre-execute` 的 `ask` 审批；deploy / install 支持 `dryRun`。
- deploy / install 后台优先：有 `dsh-jobs-local` 时返回 jobId，没有时前台执行。
- 读路径可选 `allowedRoots` 收紧；`diagnose` 只接受 `.log` / `.txt`，单文件 ≤ 20 MB。
- 永不注册 `run` / `login` / `accounts`。
