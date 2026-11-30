# 参与开发

给要改代码、加用例、写 ADR 的人。只想用的话看 [README.md](README.md) 就够了。

## 这是什么项目

一个**开源参考实现**，不是商业产品。目标是让别的启动器 / AI 客户端能直接复用这套分层与
协议，所以：

- 许可证必须宽松（MIT），不能掺 GPL 代码
- 依赖越少越好——参考实现的价值在于「能被读懂」，不是「功能多」
- 优先把边界写清楚（`core/` 只依赖 Node 内置 + undici + fflate），而不是堆特性

## 环境

```bash
npm install
npm run build      # tsc → dist/
npm run lint       # Biome：格式 + lint
npm run typecheck  # 只检查不产出
npm test           # 单元测试，全部离线
npm run check      # lint + typecheck + test，提交前一条命令
npm run e2e        # 实测，默认 T0 + T1
```

改了 CLI 行为先跑 `npm run build`——`e2e` 调的是 `dist/cli/index.js`，不是源码。

## 测试

**单测**（`src/**/*.test.ts`，`node:test` + `tsx`）：不联网、不写工作区，秒级。改任何
`core/` 模块都该带一条。

**实测**（`scripts/e2e.ts`）：只通过 `dist/cli/index.js` 和 MCP stdio 调用，断言退出码、
剥掉 ANSI 的文本、JSON 字段、文件系统事实。**不测文案排版**。

```bash
npm run e2e                # T0 离线 + T1 只读网络
npm run e2e -- --tier 0    # 只跑离线（CI 就是这条）
```

- 证据落在 `.tmp-e2e/<时间>/<用例>/`，每次调用的 args、退出码、stdout、stderr 都在里面
- 已知缺陷用 `knownIssue` 标记：失败记 KNOWN 不算红，修好变 XPASS 提示删标记
- T2–T4（真实下载 / 真启动 / 故障注入）已实现，默认不跑：需要网络、游戏窗口与本机实测目录

**形状探针**（`npm run smoke:auth`）：用无效令牌打真实端点，断言拿到的是 401 而不是 400。
单测里的假 `HttpClient` 不校验请求体，上游契约只能靠这条兜住。需要网络，不进 CI，发版前跑。

**夹具**：`fixtures/` 被 gitignore，靠脚本现造：

```bash
node scripts/make-fixture.mjs            # demo.mrpack / closure.mrpack
node scripts/make-instance-fixture.mjs   # instance-ok / instance-miss
node scripts/make-real-pack.mjs          # real-pack.mrpack（真实 URL 与 sha1）
node scripts/make-cf-fixture.mjs         # cf-pack.zip（CurseForge 清单）
```

E2E-103 / E2E-104 依赖后两个夹具，缺了会记 SKIP。

`fixtures/mcroot` 这类大件（真实原版 jar、libraries）不在仓库里，依赖它的用例在干净环境
会记 SKIP，不是假红。

## 文档与技能

- 面向用户的文案（README、插件 README、市场索引、仓库描述）按 [docs/agents/doc-style.md](docs/agents/doc-style.md) 写；那里只放工具判不了的判断题。
- README 的安装段只写命令与前置条件，不写「是否已发布」；发布状态由 `npm view blockpilot version` 回答，写进文档就会过期。
- 命令表由 `src/cli/readme.test.ts` 与 `registry.ts` 对齐，新增命令必须同时改 README。
- 安装流程（Node 校验、数据目录询问、npm 安装、自检、MCP 配置）写在 README 的「安装」与「程序接口」两节；改安装方式或 MCP 暴露面时同步更新。
- DSH 适配层是可选消费者，不是安装前提；新增宿主适配时也按这个口径写文档。

## 提交

- 一个提交解决一件事，标题 `type(scope): 中文短句`（`fix` / `feat` / `docs` / `test` / `chore`）
- body 写**为什么**和证据，不写「改了哪些文件」——那是 diff 的活
- 修 bug 的提交尽量带一条会红的用例
- 不跳过 hook，不 `--amend` 已推送的提交
- 本地钩子：`npm install` 会自动接线（`scripts/install-hooks.mjs`），提交前跑 lint + typecheck。
  不想用就 `git config --unset core.hooksPath`

## 评审

命名与注释的规则见 [docs/agents/code-style.md](docs/agents/code-style.md)，口径沿袭 Google
TS Style Guide 并登记了偏离。格式、lint、类型由工具兜住。评审只读 diff，不需要重新探索
代码。以下几条是判断题，类型检查与测试兜不住：

- **注释解释「为什么现在这样」**：历史（「以前……怎么错」）放 ADR 或提交信息；
  代码里只留导致当前写法的原因。
- **新行为必须带着它的注册表**：新事件码、Finding、CLI 命令、E2E 用例都要同时更新
  对应表与文档（多数已由 typecheck / 测试覆盖，评审只需确认没有绕过）。
- **优先扩展现有模块**：能在 `preflight/report.ts`、`instance/lock.ts` 里加一行，就不要
  新开一层抽象；新增文件要能说清「为什么现有位置放不下」。
- **失败路径要保留旧状态**：更新/替换类操作先校验再删旧文件；失败时 lock 与磁盘都不动。

## 设计决策

改行为之前先看 `docs/adr/`——那里解释了为什么某个看起来奇怪的选择是对的，比如：

- ADR-0025：整合包的「缺依赖」为什么只报 warning 不报 BLOCKED
- ADR-0026：版本不匹配按方向分级（低于声明 = blocker，高于声明 = warning）

新增决策写成 ADR，格式照现有的来：Context / Decision / Consequences / Alternatives / 验证。

**什么该写成 ADR**：改变结构、边界、公共契约或分层规则的决策。修复类改动——一个 bug、
一个边界条件、一次参数调整——不单开编号：写进提交信息的 body，或追加到已有 ADR 的
「修订」小节。判断标准是「删掉这条记录，半年后的人会不会重新做出相反的决定」；会，
才值得一个编号。ADR 数量不是产出指标。

ADR 被后续决策推翻时，旧的那条只改 Status（`Superseded by ADR-00xx`），不删文件、
不改正文——它是决策链的历史。

术语以 [GLOSSARY.md](GLOSSARY.md) 为准——「实例」「实例目录」「预检」「判定」这些词在代码
和文档里必须是同一个意思。

## CI

`.github/workflows/ci.yml`，Windows + Ubuntu 双平台：

```
npm ci → lint → typecheck → build → smoke:entry → test → 造夹具 → e2e --tier 0
```

注意：workflow 里给 `env` 写代理变量时**只能写一组大小写**。GitHub 校验 env 名不分大小写，
同时写 `HTTPS_PROXY` 和 `https_proxy` 会让整个 workflow 变成 `Invalid workflow file`，
而且表现为**零 job、创建与失败同一秒**——从日志里看不出任何线索，只能去 run 页面的
Annotations 里找。

另外 `npm test` 的 glob 必须带引号：`tsx --test "src/**/*.test.ts"`。不加引号时 bash 会把
`**` 当 `*`、只展开一层目录，Linux 上会漏掉三分之二的测试文件——而结果是绿的。

## Issue

Issue 与 triage 标签的用法见 `docs/agents/issue-tracker.md`、`docs/agents/triage-labels.md`。
