# 功能完整性检测 · 2026-12-08

最新结论：本次审计复现的 7 类缺陷均已修复，新增回归测试与真实克隆启动复验通过。完整冷安装矩阵、Microsoft 人工登录与跨平台真机验收仍未完成，不能据此宣称所有使用场景均已验收。

检测基线为提交 `56f61f0`，core `0.4.0`、DSH 插件 `0.2.0`；本机 Windows、Node `24.22.3`。首次检测仅记录问题，后续已在当前工作区修复。

## 修复与复验

| 缺陷 | 修复结果 |
|---|---|
| DSH 新建实例与 Java 安装预演产生副作用 | 预演直接返回计划，不消费安装 Operation；回归测试确认不请求网络、不创建安装目录、不修改已有实例 |
| create 忽略下载失败 | 检查原版和加载器结果的 `failed`，失败时返回稳定错误码，不再输出成功结果；新增 E2E-038 覆盖真实 CLI 退出码 |
| clone 丢失原生库，launch 未发现 | 克隆保留 `natives`；启动计划检查原生库文件，只有目录或 JNA 临时文件不能视为已安装；新增 E2E-039 |
| 限时停止掩盖启动崩溃 | 记录明确的致命启动错误，即使未达到日志静默时限或进程退出 0 仍判失败；E2E-301 增加音频初始化与致命错误断言 |
| Windows 凭据 Unicode 往返损坏 | PowerShell 显式使用 UTF-8 输入与输出；原有凭据测试和独立 DPAPI Unicode 探针通过 |
| 合法离线名误报警告 | 仅在用户名不符合字符及长度规则时警告；覆盖 Steve、Player 与非法用户名 |
| 随包操作说明中的错误命令 | 改为 `diag --file <日志路径> --json`，说明 JSON 支持按命令区分，其他命令可用 `--events`；已同步客户端技能副本 |

| 修复后检查 | 结果 |
|---|---|
| core / CLI / scripts 单测 | 632 / 632 通过，0 跳过 |
| DSH 插件单测 | 46 / 46 通过，0 跳过；PowerShell 与 Git POSIX sh 均实际执行参数传递测试 |
| Biome、类型检查、core 与 DSH 构建 | 全部通过 |
| 公共包入口、MCP 冒烟、技能校验 | 全部通过；公共包入口包含 50 个必需导出 |
| T0 离线端到端 | 40 / 40 通过，包括新增 E2E-038、E2E-039 |
| T1 只读联网与 T4 故障注入 | 10 / 10 与 4 / 4 通过 |
| 真实克隆启动 | CLI 将 FO 克隆到 `audit-fixed-20261208`，运行 60 秒后正常限时停止；日志确认声音、纹理、SDL 原生库完成初始化，无原生库加载失败 |

最终 E2E 证据：`.tmp-e2e/20261208-131719/report.md` 的 T0 与
`.tmp-e2e/20261208-131845/report.md` 的 T1、T4，合计 54 项通过、0 跳过。
前一轮 T1、T4 中的网络失败由执行环境的 EACCES 导致，允许联网后重跑通过。
E2E-038 初次复验暴露测试脚本把文件 URL 字符串用作 Windows 文件路径，已修正并通过。

真实克隆日志保存在 `.tmp-functional-audit/evidence/clone-fixed-startup.log`。
临时实例已通过 CLI 删除；其残留 CrashAssistant 子进程经创建时间与启动参数核对后结束。

### DSH 功能补齐与发布复验（core 0.4.1 / 插件 0.2.1）

- 启动命令按 PowerShell / POSIX sh 引用参数并先切换实例目录；覆盖空格、引号、特殊字符与空参数，令牌在引用前脱敏。
- Java 选择优先级为本次参数、实例配置、自动选择，回归测试覆盖保存的 Java 路径与显式覆盖。
- `blockpilot_deploy.packPath` 支持 Modrinth slug，复用 core resolver；预演仅查询版本、大小与哈希，不下载、不创建 root，正式查询和下载在可取消的后台任务中执行。
- slug 回归测试覆盖元数据查询、哈希校验下载、原版与 Fabric 安装、完整 lock 和后台任务完成；取消继续保留 AbortError。
- DSH `0.2.3-alpha.3` 使用本地模型响应替身驱动真实宿主，启动命令、create 预演、Java 安装预演、本地包部署预演通过；工具注册数分别为 10 / 19，未执行游戏。
- 当前版本在 DSH `0.2.2-rc.5` 的运行时复验尚未完成，历史版本的运行记录不作为本次验收。

本轮证据：`.tmp-functional-audit/core-tests-dsh-fix-final.txt`、
`.tmp-functional-audit/plugin-tests-release.txt`、`.tmp-e2e/20261208-151751/report.md`、
`.tmp-functional-audit/dsh-runtime-evidence/0.2.3-*.json`。

以下保留首次检测记录，其中的失败数与缺陷位置描述的是修复前状态。

## 功能覆盖

| 能力 | 当前实现与验证 |
|---|---|
| 整合包安装 | mrpack、CurseForge zip、Modrinth slug 已实现；真实包预检与依赖下载通过，未重跑完整冷安装矩阵 |
| 加载器 | Fabric、Quilt、Forge、NeoForge 已实现；本次真实启动覆盖 Fabric，其余主要由现有单测验证 |
| 预检 | Java、内存、依赖、重复模组、冲突、assets、版本身份等均有实现，离线与联网用例通过 |
| 启动 | 命令生成、离线账号、配置、进程控制、日志均已实现；正常实例限时启动用例通过 |
| 实例管理 | 新建、列表、复制、删除预览、配置、模组启停、verify、update 均有入口；新建与克隆存在下述缺陷 |
| 诊断 | 常规日志、hs_err、crash report、栈帧归因均有实现；真实崩溃样本通过 |
| Microsoft 登录 | 认证链、账号存档与刷新已实现；本次未做人工设备码登录，README 仍提示应用审核限制 |
| CLI / MCP / DSH | 24 个 CLI 命令、3 个 MCP 工具、19 个 DSH 工具均已注册；DSH 默认 10 个只读、另有 9 个写工具 |

## 检查结果

| 检查 | 结果 |
|---|---|
| Biome | 349 个文件通过 |
| 源码与 scripts 类型检查 | 全部通过 |
| core 与 DSH 构建 | 全部通过 |
| 公共包入口 | 48 个必需导出通过 |
| core / CLI / scripts 单测 | 622 项：621 通过、1 失败、0 跳过 |
| DSH 插件单测 | 40 / 40 通过、0 跳过 |
| T0 离线端到端 | 38 / 38 通过 |
| T1 只读联网 | 10 / 10 通过 |
| T2 真实下载 | E2E-204 通过：补装 Sodium、哈希校验、二次缓存复用 |
| T3 真实启动 | E2E-301 通过：FO 实例运行 60 秒后自动结束；没有人工验收游戏画面 |
| T4 故障注入 | 4 / 4 通过 |
| MCP 冒烟 | 工具发现与本地预检、诊断调用通过 |
| 符号链接 CLI 入口 | Windows 当前权限不足，脚本明确 SKIP，不能记为通过 |
| GitHub 未关闭 issue | 通过连接器查询，返回空列表；本机没有可用 gh |

现有 E2E 合计执行 54 项、全部通过。额外缺陷复核没有计入这 54 项。

当前环境没有 npm 命令入口，因此通过已安装的 `biome.cmd`、`tsc.cmd`、`tsx.cmd` 和 Node 直接执行 package.json 对应命令。受限环境中的 tsx 读取 Windows 用户信息报 `uv_os_get_passwd ENOMEM`，切换普通执行环境后测试正常运行；这项环境故障未计为项目单测失败。

## 已复现的缺陷

### P1：DSH 的新建实例和 Java 安装预演会写盘

位置：`integrations/dsh-blockpilot/src/tools/create.ts:61`、`integrations/dsh-blockpilot/src/tools/java-install.ts:45`、`integrations/dsh-blockpilot/src/adapter/write.ts:33`。

`runWrite` 的 dry-run 分支仍会消费传入的真实 Operation。这两个工具没有向 core 传递预演语义，core 本身也没有对应 dry-run 选项，因而执行实际创建或安装流程。

复核 `blockpilot_create({gameVersion:'1.21.1', dryRun:true})`，复用既有缓存：返回正常 CreateResult，实例目录、`mmc-pack.json`、`mods/`、`natives/` 均已创建。预演分支还跳过了 `assertInstanceFree`，已有实例也缺少这一层保护。

复核 `blockpilot_java_install({major:999, dryRun:true})`：因不存在对应 Java 构建而失败，但 `<root>/java` 已创建。源码路径继续到真实下载与解压；本次用不存在的大版本避免实际下载。

应让预演返回独立计划，确保不执行写盘 Operation，并补两条“不创建目标路径”的契约测试。

### P1：create 忽略下载失败，缺少 client jar 仍返回成功

位置：`src/core/create/index.ts:68`、`src/core/create/index.ts:108`、`src/cli/commands/create.ts:116`。

原版安装结果通过 `failed` 数组报告逐文件失败，create 只要收到 result 就设置 `vanillaOk=true`。加载器结果同样只取版本号，未检查 `failed`。外层 CLI 的结果退出码固定为 0。

在独立测试目录，用临时 HTTP 响应替身令所有 client jar 下载返回 503；仍通过构建后的真实 CLI 执行 create，没有重写安装逻辑。结果如下：

```text
下载日志：1.21.1.jar，所有源都失败，HTTP 503
退出码：0
结果：playableVersionId = 1.21.1
client jar 存在：false
实例身份文件存在：true
```

应汇总原版和加载器步骤的失败项，阻止输出“实例就绪”，并返回失败退出码。

### P1：克隆实例跳过原生库，无法直接启动，完整性检查也未发现

位置：`src/core/instance/clone.ts:25`、`src/core/launch/plan.ts:162`。

通过 CLI 将可运行 FO 实例克隆到测试实例。clone 跳过了实例专属的 `natives/`，启动前也没有重建步骤：

```text
clone：323 个文件，skipped = logs / natives / saves
verify：checked=50，ok=50，okAll=true
launch：missing=[]，退出码 0
java.library.path 指向的目录存在：false
实际 run：UnsatisfiedLinkError: Failed to locate library: lwjgl.dll
diag：verdict=crash，primary.kind=natives
```

应复制或重建原生库，或者明确将克隆结果标为待补装。启动前的缺失检查也应覆盖必需原生库。

### P2：限时启动可能将已经崩溃的实例报告为成功

位置：`src/core/launch/run.ts:225`。

上述克隆实例在启动约 16 秒时报告原生库加载失败，使用 `--stop 20` 时仍显示“已到时限结束”，退出码为 0；随后 diag 同一份日志判为 crash。

当前识别要求最后日志静默至少 20 秒且以栈帧结尾。错误发生在停止时限前不足 20 秒时无法满足条件。现有 E2E-301 只断言启动行、模组加载行与退出码，不能覆盖这种短时启动失败。

应区分明确的致命启动错误与单纯超时结束，并增强启动成功断言。

### P2：Windows 凭据存储损坏非 ASCII 文本

位置：`src/core/auth/credentials.ts:109`。

唯一失败的现有单测是 `src/core/auth/credentials.test.ts:26`。全量和单独运行均重现：期望测试值末尾为“秘密”，实际读回为“绉樺瘑”。

固定测试文本、只改变 PowerShell stdin 编码的对照探针显示：默认设置往返不一致；显式设置 `[Console]::InputEncoding` 为 UTF-8 后往返一致。生产代码没有设置该编码。

实际 OAuth refresh token 通常为 ASCII，本次没有证明真实令牌会损坏；已证实的是凭据后端的 Unicode 往返契约失败，导致全量检查不能通过。

### P3：合法离线用户名被无条件警告

位置：`src/cli/render/auth.ts:27`、`src/cli/commands/launch.ts:83`、`src/cli/commands/run.ts:88`。

`renderOfflineNameWarning` 无条件输出警告，调用处也没有用户名校验。`launch --offline --user Steve` 实测仍提示“Steve 不符合规则，联机会被拒”；默认 Player 同样被误报。

应只在用户名未通过字符和长度校验时发出警告。

### P2：随包分发的操作说明提供了错误命令

位置：`skills/blockpilot-modpack/SKILL.md:26`、`skills/blockpilot-modpack/SKILL.md:35`。

说明要求 `blockpilot diag <日志路径> --json`，但 diag 只读取 `--file`，位置参数被忽略。实测提供真实崩溃日志路径、同时将 root 指向无日志的测试根目录，命令仍报“没有可分析的日志”；改成 `diag --file <日志路径> --json` 后正确识别 Controlify。

说明还声称“命令都支持 --json”，实测 `launch --json` 被拒绝。Agent 按此说明操作可能分析错误实例或使用无效参数。

应更正 diag 命令，明确哪些命令支持 JSON；其他命令可使用现有 `--events` 协议。

## 验证边界

- 本次没有重跑完整 T2：Java 大包下载、四种加载器完整冷安装、整合包全量首次部署均未全部重验。
- 本次没有进行真实 Microsoft 账号授权、DSH 桌面端人工审批和真实后台取消。插件单测通过不代表这些人工流程已验收。
- Linux / macOS 真机启动未验证；根 README 也明确标记这一限制。CI 当前矩阵只有 Windows 与 Ubuntu。
- 新建实例只编排原版与加载器，不下载 assets；在全新 root 下仍需额外安装 assets，不能将暖缓存下的成功推及首次使用。
- GUI 与自动求解最合适的模组版本是明确排除的产品范围，本次没有计为缺失功能。

## 证据与复核命令

自动测试证据保存在仓库的忽略目录：

- `.tmp-e2e/20261208-104929/report.md`：T0 + T4，42 项。
- `.tmp-e2e/20261208-105132/report.md`：T1，10 项。
- `.tmp-e2e/20261208-105745/report.md`：T2 E2E-204，1 项。
- `.tmp-e2e/20261208-105955/report.md`：T3 E2E-301，1 项。
- `.tmp-functional-audit/`：额外复核探针、固定响应替身及证据；不随 npm 包分发。

本次创建的三个 `audit-*` 实例已通过 CLI 清理；克隆崩溃产生的 CrashAssistant 子进程在核对路径与创建时间后结束。崩溃日志副本已保留在 `.tmp-functional-audit/evidence/clone-startup.log`。

```powershell
./node_modules/.bin/biome.cmd check .
./node_modules/.bin/tsc.cmd --noEmit
./node_modules/.bin/tsc.cmd --noEmit -p tsconfig.scripts.json
./node_modules/.bin/tsc.cmd -p tsconfig.build.json
./node_modules/.bin/tsc.cmd -p integrations/dsh-blockpilot/tsconfig.json
./node_modules/.bin/tsx.cmd --test 'src/**/*.test.ts' 'scripts/**/*.test.ts'
./node_modules/.bin/tsx.cmd --test 'integrations/dsh-blockpilot/test/**/*.test.ts'
./node_modules/.bin/tsx.cmd scripts/e2e.ts --tier 0,4 --no-build
./node_modules/.bin/tsx.cmd scripts/e2e.ts --tier 1 --no-build
./node_modules/.bin/tsx.cmd scripts/e2e.ts --tier 2 --only E2E-204 --no-build
./node_modules/.bin/tsx.cmd scripts/e2e.ts --tier 3 --only E2E-301 --no-build
node scripts/entry-smoke.mjs
node scripts/dsh-mcp-probe.mjs
```

修复顺序：先修 DSH 预演副作用、create 失败汇总、clone 原生库，再修启动状态误判、凭据编码与操作说明。
