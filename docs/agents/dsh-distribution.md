# DSH 分发：索引源、投稿列表与商店插件

回答「插件上架了吗」之前先读这一页。三条路互不替代，先分清问的是哪一条：

| 路 | 要不要提交 | 谁决定收录 |
|---|---|---|
| 官方 | 没有商店可提交 | 只有索引源，用户自己填 URL |
| 投稿列表（`awesome-dsh-plugin`） | **要提 PR** | CI 形式检查 + 维护者读代码 |
| 抓取型商店（`dsh-plugin-shop` 等） | 不用 | 从 npm / GitHub topic 自动抓 |

## 官方：只有索引源，没有商店

官方文档 `https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market` 明写
「DSH 不内置任何索引源」。用户在「插件 → 发现 → 添加索引源」里手填一个 `index.json` 的 URL，
才能浏览和安装。每个索引源属于当前 profile。

官方这条路上没有「提交到商店」这个动作。我们的索引就是商店：

- 索引：`https://limingzxc.github.io/BlockPilot/index.json`
- 内容：`integrations/dsh-blockpilot/site/`，由 `.github/workflows/dsh-market.yml` 部署
- 用户侧：加上这个 URL 后，卡片显示 `BlockPilot（beta）` 与最新可装版本

## 投稿：awesome-dsh-plugin 列表

入口 `https://github.com/awesome-dsh-plugin/awesome-dsh-plugin`，规则在它的 `contributing.md`。
一次 PR **只加一个文件**，README 由脚本生成，手工改 README 是常见事故源：

`data/plugins/limingzxc__BlockPilot--integrations-dsh-blockpilot.yml`

```yaml
url: https://github.com/limingzxc/BlockPilot/tree/main/integrations/dsh-blockpilot
name: limingzxc/BlockPilot#dsh-blockpilot
category: tools
description:
  en: 'Minecraft modpack tools for DSH: preflight checks, crash-log diagnosis, lock-file verification, modpack deploy and missing-mod backfill, and launch-command generation that never starts the game.'
  zh: 'DSH 里的 Minecraft 整合包工具：预检、崩溃日志归因、按 lock.json 校验已装文件、部署整合包与补装缺失模组，并生成启动命令（不代启动游戏）。'
```

要点，都是 CI 或人审会挡的：

- **文件名 = url 推的 slug**：`owner__repo`；子目录条目是 `owner__repo--子目录路径用 - 连接`。
- **url 指向子目录**：gate 读的是 url 那个目录的 `package.json` 里有没有 `dsh.bundle`。
  根包 `blockpilot` 没有（它是 CLI 内核），所以条目必须指 `integrations/dsh-blockpilot`。
- **`category` 是列表自己的 23 值词表**：有 `tools`，没有 `tool`。
  我们 `dsh.catalog.category` 写的是 `tool`，那是 DSH 侧词表，不要照抄过来。
- **描述里出现 `: ` 必须加引号**，否则 YAML 会当成嵌套键；文件里不写注释，注释会成为条目内容。
- 收录门槛：仓库满 1 天、有 `dsh-plugin` topic、真实可用代码、描述与代码核对得上。
- 一次 PR 最多 3 条；只改自己那一条，不动他人条目。
- 被打回时维护者打 `held: author`——**不是拒绝**，是停在合并队列里等修改；改完推同一分支，
  再留一条评论说明改了什么，标签不会自己消失。

提交前先本地跑官方校验，能省掉一轮 CI：

```bash
mkdir -p /tmp/awesome && cd /tmp/awesome && mkdir -p data/plugins
# 把条目文件放进 data/plugins/，文件名用上面的 slug
curl -sO https://raw.githubusercontent.com/awesome-dsh-plugin/awesome-dsh-plugin/main/scripts/lib/entries.mjs
npm i js-yaml        # entries.mjs 直接 import 它
node --input-type=module -e "
import { readEntries, validateEntries, slugFor } from './entries.mjs'
const e = readEntries('data/plugins')
console.log(validateEntries(e), slugFor(e[0].url))
"
# problems 为空数组、slug 与文件名一致，才去提 PR
```

## 抓取型商店：靠抓取，不靠申请

社区把商店做成了插件，装进 DSH 后长出图形界面。这三家自动抓取，作者不用提交：

| 商店插件 | 抓取来源 | 刷新 |
|---|---|---|
| `dsh-plugin-shop` | npm keyword `dsh-plugin` / `deepseek-harness`，和 GitHub 同 topic | 每日构建静态目录，索引有 `builtAt` |
| `dsh-plugin-hub` | GitHub `topic:dsh-plugin` | 客户端同步，装好后同步一次即可见 |
| `dsh-plugin-marketplace` | 同类目录 | 随版本 |

因此仓库的 npm keywords 与 GitHub topic 都是分发资产，不能删：`package.json` 里的
`dsh-plugin`、`deepseek-harness`，仓库 topic 里的 `dsh-plugin`。

## 商店从 npm registry 读元数据

`dsh-plugin-shop` 的构建只读 registry 上的 `package.json`，不打开 tarball、不装包。
所以：

- `dsh.catalog`（分类、中英摘要、能力）与 `icon` 改完**必须发版**才会被读到。
- `icon` 要在包内、且列在 `files` 里；超过 32 KiB 或格式不符时卡片退回默认图。
- 索引条目的 `engines.dsh` 要与包清单一致，`publishTimestamp` 用 npm 上的真实发布时间。

投稿列表的 npm 关联同理：包的 `repository` 字段要指回被收录的仓库，映射从 registry 自动采集，
条目里手写 `npm:` 会被拒。

## 查「收录了没有」

先看时间，再搜名字。目录是每日构建的，刚发版当天查不到是正常现象。

```bash
# 我们自己的索引：版本与发布时间
curl -s https://limingzxc.github.io/BlockPilot/index.json |
  node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).plugins[0].versions.map(v=>v.version).join(' ')"

# 投稿列表里有没有我们：文件名就是 slug，200 即已收录
curl -s -o /dev/null -w "%{http_code}\n" \
  https://raw.githubusercontent.com/awesome-dsh-plugin/awesome-dsh-plugin/main/data/plugins/limingzxc__BlockPilot--integrations-dsh-blockpilot.yml

# 第三方目录的快照时间
curl -s https://livxue.github.io/dsh-plugin-shop/v1/index.json | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).builtAt"
```

判断用 `raw.githubusercontent.com`，不要用 `api.github.com/.../contents`：匿名访问撞 60 次/小时的
限流，拿到的是 403 而不是 404，看起来像「没收录」。

搜索大目录时流式过滤，不要先落盘：分片有几十 MB，`grep -o` 命中后 `head` 会让 curl 提前断开。

```bash
curl -s https://livxue.github.io/dsh-plugin-shop/v1/index.json |
  node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).plugins.url"
# 把上面输出的文件名接到 v1/ 后面，再流式搜索
curl -s "https://livxue.github.io/dsh-plugin-shop/v1/<plugins 文件名>" | grep -o "dsh-blockpilot" | head -1
```

判断收录与否只看两件事：**目录快照时间是否晚于发布时间**、**包名是否出现**。
快照比发布早，答案就是「还没到下一次构建」，不需要改任何代码。

## 发布顺序

1. npm 发 `blockpilot`（core）→ 2. 改插件依赖为 `~x.y.z` 并发 `dsh-blockpilot` →
3. 索引补版本条目（`npm run check:dsh` 会校验）→ 4. 等第三方目录下一次构建。

投稿列表**不在这条链上**：条目里没有版本字段，版本由 npm 映射而来，所以每次发版不用改条目。
只有描述、分类、url 变了才需要再提 PR。
