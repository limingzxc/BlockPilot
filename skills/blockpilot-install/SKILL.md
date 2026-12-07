---
name: blockpilot-install
description: 安装或重装 BlockPilot CLI，包含 Node 校验、询问 Minecraft 数据存放位置、npm 安装或源码构建、自检和 MCP 配置。当用户要求安装 BlockPilot、设置数据目录或配置 MCP 时使用。不用于改造源码或排查崩溃。
---

# BlockPilot 安装

把 BlockPilot 装到本机并验证可用。先看 npm 上有没有可用版本，有就 `npm install -g blockpilot`；只有用户要改源码或跑未发布的提交时，才从源码构建。

## 1. 前置检查

```bash
node --version
```

- 要求 `>= 22.19.0`。低于此版本时停下，告诉用户先升级 Node，不要绕过继续。
- 记下平台（Windows / macOS / Linux）与 shell，后续命令据此选择。

## 2. 询问数据存放位置

安装前先问用户把 Minecraft 数据放在哪，不要替用户假定。`--root` 下会生成 `versions/`、`assets/`、`libraries/`、`instances/`、`java/`。

- 默认值：Windows `%APPDATA%\BlockPilot`，macOS `~/Library/Application Support/BlockPilot`，Linux `~/.local/share/blockpilot`。
- 首次资源约 150 MB，整合包另计；系统盘空间紧张时可以换到数据盘，例如 `D:\BlockPilot`。
- 不要选 `Program Files` 等需要管理员权限的目录。确认目录可写。
- 选定后后续命令都用同一个 `--root`，不要反复问。

## 3. 安装

先查 registry，有版本就从 npm 装，装完直接到第 4 步：

```bash
npm view blockpilot version
npm install -g blockpilot
```

- 查询失败或返回空（下架、当前网络不可达）时改走下面的源码方式，不要停在错误上。
- 不要再 clone、不要再 `npm link`。
- 全局安装的 MCP 入口是 `<npm root -g>/blockpilot/dist/mcp/server.js`，第 6 步用这个路径。

源码方式，只在用户明确要改代码、或用未发布的提交时：

```bash
git clone --depth 1 https://github.com/limingzxc/BlockPilot.git <目标目录>
cd <目标目录>
npm ci
npm run build
npm link
```

- 当前目录已经是仓库（`package.json` 的 `name` 为 `blockpilot`）时就地构建，不要重复 clone。
- 必须先 `npm ci` 再构建。依赖未装时 `npm run build` 会报 `tsc 不是内部或外部命令`。
- 只用 `npm run build`，不要 `npx tsc`：registry 上有废弃的同名包。
- 构建后确认 `dist/cli/index.js` 与 `dist/mcp/server.js` 都存在。
- 用 `npm link`。不要 `npm install -g github:...`：`dist/` 不入库，`prepare` 只装 git hook、不构建。
- `npm link` 在 Windows 无符号链接权限时报 EPERM 时，改用打包安装：

```bash
npm pack
npm i -g ./blockpilot-<package.json 里的 version>.tgz
```

- `github.com:443` 可能被拦。失败时先问用户是否有可用代理或本地已有副本，不要反复重试。

## 4. 自检

```bash
blockpilot --version
blockpilot --help
```

- `--version` 打印裸版本号（如 `0.4.0`），退出码 `0` 即安装成功。把这个号告诉用户，不用再翻 `package.json`。
- 找不到命令时是 PATH 问题：让用户重开终端，或给出 `npm prefix -g` 下 bin 的绝对路径；不要为此改动系统 PATH 或 shell profile。
- 之后需要 Java 时：`blockpilot java --root <root>` 查看本机可用版本，`blockpilot java install <major> --root <root>` 下载到 `<root>/java`。

最后复述数据根目录与 BlockPilot 版本。

## 5. 让日常操作技能生效

npm 包里带两个技能：本文（安装）与 `blockpilot-modpack`（日常操作的「需求 → 命令」映射）。把 `$(npm root -g)/blockpilot/skills/blockpilot-modpack` 整个目录装进客户端技能目录；客户端不支持技能就跳过，改为在用户项目根目录写规则。

## 6. 输出 MCP 配置（仅在用户需要时）

BlockPilot 的 MCP 提供三个只读工具：`preflight_modpack`、`diagnose_crash`、`list_instances`。

**先取两个绝对路径**，不要只写 `node`：

```bash
npm root -g          # → <npm root -g>，拼 <npm root -g>/blockpilot/dist/mcp/server.js
npm prefix -g        # → node.exe 通常在同级的 bin 下；不确定就用 `node -e "console.log(process.execPath)"`
```

源码方式则用仓库路径 `dist/mcp/server.js`。

```json
{
  "mcpServers": {
    "blockpilot": {
      "command": "<node 的绝对路径>",
      "args": ["<npm root -g>/blockpilot/dist/mcp/server.js"]
    }
  }
}
```

`command` 写绝对路径的原因：MCP 宿主起子进程时的 PATH 不一定包含 node 所在目录，终端里 `node --version` 正常、换成 `"command": "node"` 却报找不到可执行文件（issue #25）。

写完之后**必须做这两步，缺一步列表里都不会出现 blockpilot**：

1. **完全退出客户端再启动**。MCP 服务器列表在启动时构建，运行中改 `mcp.json` 不会被感知。
2. 重启后打开「连接器 → 自定义连接器 → MCP 服务管理」，对 `blockpilot` 点 **「信任」**。新服务器默认未信任，未信任的不会加载。

入口位置容易找错：主连接器列表只显示市场连接器，自定义 MCP 在右上角的「自定义连接器」里。

**自检（不依赖客户端，先把「配置对不对」和「客户端认不认」分开）**：把一条 `initialize` 请求喂给服务，能回 `serverInfo` 就说明配置与路径都对。

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"probe","version":"0"}}}' \
  | "<node 的绝对路径>" "<npm root -g>/blockpilot/dist/mcp/server.js"
```

- 回 `"serverInfo":{"name":"blockpilot","version":"…"}` → 配置没问题，列表里没有就是没重启或没点信任。
- 没回 → 路径或 node 版本的问题，先修这个，别去动客户端。
- 当前没有 `blockpilot mcp` 子命令，不要臆造。
- 用户只要求安装时，打印片段即可，不要擅自改客户端配置。

## 边界

- 不要替用户决定数据目录；得到明确选择后再继续。
- 安装期间不要执行 `login`、`run`、`deploy`：它们涉及账号与启动，不属于安装。
- 装完之后日常操作（装包、启停模组、查崩溃）走 `blockpilot-modpack` 技能里的命令，
  **不要自己写脚本下载 jar 或拼 java 命令**。
- 不要在用户不知情时修改全局 npm 配置、PATH 或 shell profile。
- 失败时报告具体命令、退出码与原始错误，不要用降级方案掩盖。
