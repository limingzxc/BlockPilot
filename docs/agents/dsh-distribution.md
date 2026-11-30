# DSH 分发：索引源与商店插件

回答「插件上架了吗」之前先读这一页。结论先说：**DSH 没有官方商店，也没有提交入口**；
能做的只有 npm 发布 + 自建索引源 + 等第三方目录抓取。

## 官方：只有索引源，没有商店

官方文档 `https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market` 明写
「DSH 不内置任何索引源」。用户在「插件 → 发现 → 添加索引源」里手填一个 `index.json` 的 URL，
才能浏览和安装。每个索引源属于当前 profile。

所以「发布到商店」这个动作不存在。我们的索引就是商店：

- 索引：`https://limingzxc.github.io/BlockPilot/index.json`
- 内容：`integrations/dsh-blockpilot/site/`，由 `.github/workflows/dsh-market.yml` 部署
- 用户侧：加上这个 URL 后，卡片显示 `BlockPilot（beta）` 与最新可装版本

## 第三方目录：靠抓取，不靠申请

社区把商店做成了插件，装进 DSH 后长出图形界面。三家都在自动抓取，作者不用提交：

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

## 查「收录了没有」

先看时间，再搜名字。目录是每日构建的，刚发版当天查不到是正常现象。

```bash
# 我们自己的索引：版本与发布时间
curl -s https://limingzxc.github.io/BlockPilot/index.json |
  node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).plugins[0].versions.map(v=>v.version).join(' ')"

# 第三方目录的快照时间
curl -s https://livxue.github.io/dsh-plugin-shop/v1/index.json | node -p "JSON.parse(require('fs').readFileSync(0,'utf8')).builtAt"
```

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
