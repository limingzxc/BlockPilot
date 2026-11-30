# dsh-blockpilot

BlockPilot 的 DeepSeek Harness（DSH）适配层：把 Minecraft 整合包的预检、崩溃诊断、实例校验、部署与补装暴露成 DSH 工具。

[![npm](https://img.shields.io/npm/v/dsh-blockpilot?logo=npm&color=cb3837)](https://www.npmjs.com/package/dsh-blockpilot)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

状态 `0.1.1`（beta）。五个只读工具默认注册；`deploy` / `install` 默认不注册，需要 `allowWrite` 且走审批。peer 覆盖 DSH `0.2.2` 与 `0.2.3` 两条线，两条线上的写工具审批与后台 job 都已实测。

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
| `allowWrite` | `false` | 是否注册 deploy / install |
| `writeApproval` | `always` | 写工具是否走审批 |
| `java` | 未设置 | Forge / NeoForge installer 用 |
| `proxy` | 未设置 | deploy / installer 代理 |
| `concurrency` | `4` | 下载并发 |
| `maxFindings` | `50` | 预检渲染上限 |
| `allowedRoots` | 未设置 | 读工具的可选收紧 |
| `background` | `true` | 有 jobs 时后台跑 deploy / install |

## 工具

只读，默认注册：

- `blockpilot_preflight`：检查整合包或实例目录能否运行。
- `blockpilot_diagnose`：读崩溃日志，判断根因并尽量指认模组。
- `blockpilot_verify`：按 `lock.json` 核对已装文件。
- `blockpilot_logs`：列出实例日志。
- `blockpilot_update_check`：检查模组更新，不应用。

写工具，`allowWrite: true` 才注册：

- `blockpilot_deploy`：安装整合包；`dryRun` 只返回计划，正式执行走后台 job。
- `blockpilot_install`：补装缺失依赖；`dryRun` 只返回计划，正式执行走后台 job。

`run` / `login` / `accounts` 永不注册。

## 兼容矩阵

| blockpilot | dsh-blockpilot | DSH |
|---|---|---|
| 0.3.x | 0.1.x | 0.2.x |

插件依赖 `blockpilot ~0.3.0`，DSH 依赖 `>=0.2.2-rc.5 <0.3.0`。DSH 升到 0.3 时，插件开 0.2.0。

## 故障排查

- **看不到 `blockpilot_deploy` / `blockpilot_install`**：正常。写工具默认不注册，先把 `allowWrite` 设为 `true`。
- **`NEED_JAVA`**：Forge / NeoForge 需要 Java 跑 installer；在配置里给 `java`，或先跑 `blockpilot java install`。
- **`LOCK_NOT_FOUND`**：实例还没通过 `deploy` 装过，没有 `.blockpilot/lock.json`；`verify` / `update_check` 只对 deploy 出来的实例有效。
- **`verdict=unknown`**：有模组没能校验，不等于 ok；不要说「没问题」。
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

开发期 `package.json` 里 `blockpilot` 用 `file:../..`；发布前改回 `~0.3.0`。

## 许可

MIT，见 `LICENSE`。
