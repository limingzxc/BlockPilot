# DSH 插件发布 runbook

`dsh-blockpilot` 与 `blockpilot` 的发布步骤。计划里的 §11 只留指针，步骤以这里为准。

## 0. 开工前

- 版本号只改 `integrations/dsh-blockpilot/package.json` 与 `CHANGELOG.md`；`blockpilot` 的
  `VERSION` 在 `src/core/version-info.ts`，有测试盯着。
- 仓库里插件依赖保持 `"blockpilot": "file:../.."`；发布前才改成 `~0.4.1`，`prepublishOnly`
  会校验这个字段。当前插件 `0.2.1` 要求 `~0.4.1`（源码待发布）。
- 验证用的 DSH 环境放 `.tmp-dsh`（gitignore），**保留到发布结束**。装一次约 3 分钟，
  删了再装很亏。

## 1. 发布前检查

```bash
npm run check                 # lint + typecheck + 全部单测
npm run check:dsh             # 插件 build + 全部测试（含 manifest 守卫）
npm run build:dist            # 沙箱里用这条，见 environment.md
```

社区 ENTRY 检查（`--no-exec` 只做静态）：

```bash
npx -y dsh-standards@1.7.0 integrations/dsh-blockpilot \
  --scope entry --entry-claim static --no-exec \
  --runtime-version 0.2.3-alpha.3
```

期望 `recognized`、0 FAIL。DSC-11「声明的能力未被静态观测到」是规范允许的 WARN；
开发态 `file:../..` 会给 C-3.3 WARN，发布形态消失。

打包核对：

```bash
cd integrations/dsh-blockpilot
npm pkg set dependencies.blockpilot="~0.4.1"
npm pack
```

`npm pack --dry-run` 的文件列表只应有 `lib/`、`cordis.patch.yml`、`icon.svg`、`README.md`、
`CHANGELOG.md`、`LICENSE`、`package.json`；出现 `src/`、`test/`、`.tgz` 就是 `files` 写错了。

装进两条线的干净 profile（tarball 路径换成实际文件；`.tmp-dsh` 里没有全局 `dsh` 时，
用 `node <dsh>/lib/bin.js` 代替）：

```bash
# 以 .tmp-dsh 里的 DSH 安装为例，DSH_HOME 指向临时目录
dsh plugin --profile smoke add ./dsh-blockpilot-<version>.tgz
dsh --profile smoke --dump-config | grep -A2 dsh-blockpilot
```

至少覆盖 `0.2.3-alpha.3` 与 `0.2.2-rc.5` 两条线；装到的版本要等于新版本。

## 2. 发布

令牌放仓库外的临时文件（权限 600），不要写进 `.npmrc`、不要提交：

```bash
umask 077
printf '//registry.npmjs.org/:_authToken=%s\n' "$TOKEN" > /tmp/bp-npmrc
chmod 600 /tmp/bp-npmrc
```

```bash
cd integrations/dsh-blockpilot
NPM_CONFIG_USERCONFIG=/tmp/bp-npmrc npm publish --registry=https://registry.npmjs.org/ --access public
```

- 首发新包会先出现 `0.0.0-stage` 占位（description 为 “Temporary package placeholder for
  staged publishing”），约两分钟后 `dist-tags.latest` 转到正式版本；占位版不要手动删。
- stage-only 令牌下 `npm profile get` 返回 403、`npm stage list` 为空，都是正常现象。
- 回读 registry 再判断成败，别只看 `npm publish` 的 `+ pkg@version`：

```bash
curl -s "https://registry.npmjs.org/dsh-blockpilot?t=$(date +%s)" |
  node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);console.log(j['dist-tags'].latest,Object.keys(j.versions))})"
```

发布完成后把依赖改回开发态、删掉 tarball：

```bash
npm pkg set dependencies.blockpilot="file:../.."
rm -f dsh-blockpilot-*.tgz
rm -f /tmp/bp-npmrc
```

## 3. 市场索引

索引在 `integrations/dsh-blockpilot/site/index.json`，由 `.github/workflows/dsh-market.yml`
在 push 时部署到 https://limingzxc.github.io/BlockPilot/index.json 。

1. 在 `versions` 里加新版本条目：`version`、`publishTimestamp`（registry `time[version]` 的
   Unix 秒）、`source.type: npm`、`engines.dsh` 与 `package.json` 保持一致。
2. 用 DSH 的解析器校验（第二个参数是索引 URL，缺了会报 `index URL undefined`）：

```js
const { parseMarketIndex } = await import('@deepseek-ai/dsh-plugin-market-index')
const out = parseMarketIndex(raw, 'https://limingzxc.github.io/BlockPilot/index.json')
```

3. 提交推送；等 `DSH market` workflow 绿，再 curl 线上索引确认新条目与时间戳。

## 4. 发布后验证

```bash
dsh plugin --profile reg add dsh-blockpilot
dsh --profile reg --dump-config | grep -A2 dsh-blockpilot
```

两条 DSH 线都做一次，确认装到的是 npm 上的新版本（不是旧缓存）。插件 README 的
兼容说明、`CHANGELOG`、计划 §20 的发布记录一起更新。

## 5. core（`blockpilot`）

- 版本三处同步：`package.json`、`src/core/version-info.ts`、`package-lock.json`；
  `version-info.test.ts` 会提醒漏改。
- `files: ["dist", "README.md", "LICENSE"]`；`private` 已在 0.3.0 移除。
- 公共 API 变更：`src/index.ts` 与 `scripts/entry-smoke.mjs` 的 `REQUIRED` 同时改，
  `npm run smoke:entry` 会报漏导出。
- `rm -rf dist && npm run build:dist` 后 `npm pack --dry-run`，tarball 只应有 `dist` 与文档。
- 发布与回读步骤同插件；插件里的 `dependencies.blockpilot` 要跟着改成新的 `~x.y.z`。

## 6. 常见卡点

| 现象 | 原因 | 处理 |
|---|---|---|
| `E403 You may not perform that action...` | 令牌只读 / 包范围不含新包 | 换 Read and write + All packages 的 granular token |
| registry 只有 `0.0.0-stage` | 首发占位 / 分批发布未转正 | 等约 2 分钟再回读，不要删占位 |
| `npm profile get` 403 | granular token 不访问账号级接口 | 正常，不影响发布 |
| `npm run build` 报 `ETIMEDOUT` | 沙箱 safe-delete 拦截 clean | `rm -rf dist && npm run build:dist` |
| 市场索引解析报 `index URL undefined` | `parseMarketIndex` 缺第二参数 | 传线上索引 URL |
