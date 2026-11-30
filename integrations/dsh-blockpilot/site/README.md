# DSH 插件索引

这个目录是要发布到 GitHub Pages（或任意 HTTPS 静态主机）的插件索引：

- `index.json`：DSH 插件索引格式（`format: 1`）。
- `icons/blockpilot.svg`：插件图标，≤ 32 KiB。

## 发布前

1. 确认 registry 上是哪个版本：`npm view blockpilot version`、`npm view dsh-blockpilot version`；索引里只写已经存在的版本。
2. 插件发布前把 `package.json` 里的 `blockpilot` 从 `file:../..` 改成 `~0.3.0`。
3. `index.json` 的 `publishTimestamp` 取该版本的实际发布时间（Unix 秒），`npm view dsh-blockpilot time --json` 里有。
4. 整个 `site/` 目录由 `.github/workflows/dsh-market.yml` 发布到 GitHub Pages。
5. 在 DSH 的「发现 → 添加索引源」里填 `index.json` 的 URL。

`publishTimestamp: 0` 只是占位；上架前必须替换，否则「发布时间」排序会把它排到最后。索引与包清单是否一致由 `npm run check:dsh` 校验。
