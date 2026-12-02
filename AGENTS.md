## 铁律：Minecraft 操作走 blockpilot CLI

涉及 Minecraft 的操作（装整合包、装加载器、下载 jar/assets、解析 mrpack、拼启动命令、
查崩溃、核对已装文件）一律调用 `blockpilot` CLI，不要写 node / python 脚本重新实现。
自研版本漏掉哈希校验、镜像回退、重定向白名单，不会立刻报错，只会在几百行日志之后崩。

需求 → 命令的映射、以及「自研会漏什么」，见 `skills/blockpilot-modpack/SKILL.md`：
那份技能随 npm 包分发，用户侧复制进客户端技能目录即生效。

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues, managed with the `gh` CLI（已装；路径/凭据见 `docs/agents/environment.md`）. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical triage roles, label strings equal to role names (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### 安装技能

`skills/` 存放随仓库与 npm 包分发的 agent 技能，当前只有 `blockpilot-install`（安装流程）。
客户端只读自己的技能目录，改动后要同步一份过去；`.workbuddy/` 与 `.trae/` 整目录忽略，
原文只维护在 `skills/`。

### 架构与改动落点

改命令、事件码、Finding、加载器或实例状态之前，先看 `docs/agents/architecture-map.md`：
它列出每类改动必须同步的文件与不变量。

### 代码风格

命名、注释与格式规则的完整说明见 `docs/agents/code-style.md`：命名与注释沿袭 Google
TS Style Guide 的口径并登记了四处偏离；格式与 lint 以 `biome.json` 为准，编辑器保存行为以
`.editorconfig` 为准。

## 环境

网络（github 被拦 / 本地代理）、两个 git 的能力差异、issue 读写脚本、检查命令：
见 `docs/agents/environment.md`。

## DSH 插件

`integrations/dsh-blockpilot` 是 DSH 适配层。发布步骤见 `docs/agents/dsh-release.md`；
「上架商店」的投稿 PR、索引源与第三方目录抓取规则见 `docs/agents/dsh-distribution.md`；
里程碑、兼容矩阵与运行时验证记录见 `docs/agents/dsh-plugin-plan.md`。
