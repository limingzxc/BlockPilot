---
name: blockpilot-install
description: 安装或重装 BlockPilot CLI，包含 Node 校验、询问 Minecraft 数据存放位置、源码构建、全局链接、自检和 MCP 配置。当用户要求安装 BlockPilot、设置数据目录或配置 MCP 时使用。不用于改造源码或排查崩溃。
---

# BlockPilot 安装

把 BlockPilot 装到本机并验证可用。npm 上的 `blockpilot` 目前未发布（registry 返回 404），必须从源码构建；不要执行 `npm install -g blockpilot` 或 `npx blockpilot`。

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

## 3. 定位源码

若当前目录就是 BlockPilot 仓库（`package.json` 的 `name` 为 `blockpilot`），原地构建，不要重复 clone。

否则克隆到用户指定的目录：

```bash
git clone --depth 1 https://github.com/limingzxc/BlockPilot.git <目标目录>
```

`github.com:443` 可能被拦。失败时先问用户是否有可用代理或本地已有副本，不要反复重试。

## 4. 构建并全局链接

```bash
npm ci
npm run build
npm link
```

- 必须先 `npm ci` 再构建。依赖未装时 `npm run build` 会报 `tsc 不是内部或外部命令`。
- 只用 `npm run build`，不要 `npx tsc`：registry 上有废弃的同名包。
- 构建后确认 `dist/cli/index.js` 与 `dist/mcp/server.js` 都存在。
- 用 `npm link`。不要 `npm install -g github:...`：`dist/` 不入库，`prepare` 只装 git hook、不构建。
- `npm link` 在 Windows 无符号链接权限时报 EPERM 时，改用打包安装：

```bash
npm pack
npm i -g ./blockpilot-<package.json 里的 version>.tgz
```

## 5. 自检

```bash
blockpilot --help
```

- 退出码 `0` 即安装成功。CLI 没有 `--version`，版本从 `package.json` 读取后告诉用户。
- 找不到命令时是 PATH 问题：让用户重开终端，或给出 `npm prefix -g` 下 bin 的绝对路径；不要为此改动系统 PATH 或 shell profile。
- 之后需要 Java 时：`blockpilot java --root <root>` 查看本机可用版本，`blockpilot java install <major> --root <root>` 下载到 `<root>/java`。

最后复述数据根目录与 BlockPilot 版本。

## 6. 输出 MCP 配置（仅在用户需要时）

BlockPilot 的 MCP 只提供 `preflight_modpack` 与 `diagnose_crash` 两个只读工具。把 `dist/mcp/server.js` 的绝对路径填进片段：

```json
{
  "mcpServers": {
    "blockpilot": {
      "command": "node",
      "args": ["<绝对路径>/dist/mcp/server.js"]
    }
  }
}
```

- 当前没有 `blockpilot mcp` 子命令，不要臆造。
- 写入客户端配置前先确认目标文件路径；用户只要求安装时，打印片段即可。

## 边界

- 不要替用户决定数据目录；得到明确选择后再继续。
- 安装期间不要执行 `login`、`run`、`deploy`：它们涉及账号与启动，不属于安装。
- 不要在用户不知情时修改全局 npm 配置、PATH 或 shell profile。
- 失败时报告具体命令、退出码与原始错误，不要用降级方案掩盖。
