## Agent skills

### Issue tracker

Issues and specs live as GitHub issues, managed with the `gh` CLI（已装；路径/凭据见 `docs/agents/environment.md`）. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical triage roles, label strings equal to role names (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### 架构与改动落点

改命令、事件码、Finding、加载器或实例状态之前，先看 `docs/agents/architecture-map.md`：
它列出每类改动必须同步的文件与不变量。

### 代码风格

命名与注释直接套 Google TypeScript Style Guide（原文在
`docs/reference/google-styleguide/tsguide.md`，离线可读），本仓库只补差异（文件名、
测试并置、事件码、线上协议字段）。格式与 lint 以 `biome.json` 为准，编辑器保存行为以
`.editorconfig` 为准。完整说明见 `docs/agents/code-style.md`。

## 环境

网络（github 被拦 / 本地代理）、两个 git 的能力差异、issue 读写脚本、检查命令：
见 `docs/agents/environment.md`。

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep for a question about **structure, call relationships, or blast radius**, and put this rule in every subagent prompt that explores code. 约定、配置、文档类问题直接读文件——graph 里没有这些答案。Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
