# Google TS/JS Style Guide（本地副本）

`tsguide.md` 是 [google/styleguide](https://github.com/google/styleguide) 里 `tsguide.md`
的原文，逐字未改。

放在仓库里而不是只给链接，是因为这台机器与 CI 都不保证能打开 `github.com` /
`google.github.io`（见 `docs/agents/environment.md`）。外链打不开，规范就等于不存在；
而 AI 与评审都读不到，也就无从对照。

## 版本

| 项 | 值 |
|---|---|
| 上游路径 | `google/styleguide` → `tsguide.md` |
| 文件 blob sha | `c884934cbbf365dab26cb27df88858817822a354` |
| 上游最后改动 | `52f2e7406a80`，2026-11-13，*Automated export from internal guides* |
| 抓取日期 | 2026-11-29 |
| 许可证 | CC BY 3.0 Unported，全文见同目录 `LICENSE` |

## 本项目用到哪几节

正文 5000 行，大部分已经由工具兜住，不需要人读：

| 上游章节 | 本项目的执行者 |
|---|---|
| `Language features`、`Type system` | Biome `recommended` + tsc `strict` |
| `Source file structure` | Biome 的 import 排序 |
| **`Naming`** | `scripts/naming.test.ts` 抽了能机械判定的三条，其余靠评审 |
| **`Comments and documentation`** | 评审；本项目的补充见 `code-style.md` |

真正作为基线被引用的是后两节：`Naming` 与 `Comments and documentation`。

与上游不一样的地方（更严的 `any` / 非空断言、不写 `@param`、文件名只允许 kebab-case 等）
记在 [`docs/agents/code-style.md`](../../agents/code-style.md)，不在这里改原文。

## 怎么更新

上游改动不频繁。更新是一次显式的 git 操作，diff 本身就是变更记录：

```bash
TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | sed -n 's/^password=//p')
curl -sS -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github.raw" \
  https://api.github.com/repos/google/styleguide/contents/tsguide.md \
  -o docs/reference/google-styleguide/tsguide.md
git diff --stat docs/reference/
```

走 `api.github.com` 而不是网页：前者在本机可达，`github.com` 与 `google.github.io`
不一定。更新后同步改掉上表的 sha 与日期，再看 diff 判断有没有需要跟的规则变化——
这就是 vendor 的意义：上游的改动会变成一次可见的 review，而不是某天发现规范早就变了。
