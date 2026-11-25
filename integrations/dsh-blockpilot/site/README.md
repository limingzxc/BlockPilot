# DSH 插件索引

这个目录是要发布到 GitHub Pages（或任意 HTTPS 静态主机）的插件索引：

- `index.json`：DSH 插件索引格式（`format: 1`）。
- `icons/blockpilot.svg`：插件图标，≤ 32 KiB。

## 发布前

1. `blockpilot@0.3.0` 已发布到 npm。
2. `dsh-blockpilot@0.1.0` 已发布到 npm；发布前把 `package.json` 里的 `blockpilot` 从 `file:../..` 改成 `~0.3.0`。
3. 把 `index.json` 里的 `publishTimestamp` 改成实际发布时间（Unix 秒）。
4. 把整个 `site/` 目录发布到 HTTPS 静态主机（例如 GitHub Pages）。
5. 在 DSH 的「发现 → 添加索引源」里填 `index.json` 的 URL。

`publishTimestamp: 0` 只是占位；上架前必须替换，否则「发布时间」排序会把它排到最后。
