# 稳定错误码

`BlockPilotError.code` 与 `Op.failed` 的码会原样出现在 CLI、MCP 与 DSH 输出里，模型靠它
路由。文案可以改，码不能改。

这张表由 `src/core/error-codes.ts` 与 `src/core/error-codes.test.ts` 对照：源码里出现
未登记的码、注册表里有死条目、或这里漏了表格行，测试都会红。

## 认证

| Code | 含义 |
|---|---|
| `AUTH_TIMEOUT` | 设备码登录等待超时；码本身仍有效，重跑会换新码 |
| `AUTH_UNEXPECTED` | 登录过程中的未预期错误（响应形状、状态码等） |

## 整合包与部署

| Code | 含义 |
|---|---|
| `BAD_MODPACK` | 整合包无法解析：格式不支持或结构损坏 |
| `LOADER_FAILED` | 加载器没装成 |
| `NEED_JAVA` | Forge / NeoForge 需要 Java 跑 installer，但没给 |
| `UNSUPPORTED_LOADER` | 整合包用了不支持的加载器（只支持 Fabric / Quilt / Forge / NeoForge） |
| `VANILLA_FAILED` | 原版文件没装完 |
| `PACK_NOT_FOUND` | Modrinth 查不到这个 slug / project |
| `PACK_NO_FILE` | 包的最新版本没有可下载文件 |
| `PACK_QUERY_FAILED` | 查询 Modrinth 失败（网络 / HTTP） |
| `PACK_DOWNLOAD_FAILED` | 整合包文件下载失败 |
| `PACK_UNSAFE_NAME` | Modrinth 返回的文件名不安全（会写出行外路径） |

## 实例、lock 与配置

| Code | 含义 |
|---|---|
| `INSTANCE_DIR_MISSING` | 实例目录不存在，先跑 `setup` |
| `INSTANCE_EXISTS` | 目标实例名已被占用（`clone` / `create` 不覆盖已有实例） |
| `LOCK_NOT_FOUND` | 实例没有 `lock.json`，不是 `deploy` 装出来的 |
| `LOCK_CORRUPT` | `lock.json` 不是合法 JSON 或结构不对 |
| `CONFIG_CORRUPT` | `.blockpilot/config.json` 不是合法 JSON 对象 |
| `BAD_MOD_NAME` | 模组名不合法：为空、带路径分隔符、或不是 `.jar` |
| `MOD_NOT_FOUND` | `mods/` 里没有这个文件，启停无从下手 |
| `MODS_DIR_NOT_FOUND` | 实例没有 `mods/` 目录 |
| `LOADER_UPDATE_NO_RESULT` | 升级加载器后没有产出结果 |

## Java 与加载器安装

| Code | 含义 |
|---|---|
| `JAVA_NOT_FOUND` | Adoptium 没有该大版本 / 平台的构建 |
| `JAVA_EXECUTABLE_MISSING` | 托管 Java 解压后找不到 `bin/java` |
| `JAVA_PROBE_FAILED` | 探测 Java 版本失败（跑不起来或超时） |
| `JAVA_VERSION_MISMATCH` | 装到的 Java 大版本与请求不符 |
| `INSTALLER_FAILED` | Forge / NeoForge installer 非零退出（已重试一次） |
| `INSTALLER_NO_OUTPUT` | installer 报告成功，但没有生成版本 JSON |
| `NO_HASH` | 取不到 installer 的 sha1；没有哈希的文件不下载 |
| `NO_INSTALLER_VERSION` | 查不到该 MC 版本推荐的 Forge / NeoForge 版本 |
| `NO_FABRIC_FOR_VERSION` | Fabric（含 Legacy）都没有该 MC 版本的 loader |
| `NO_QUILT_FOR_VERSION` | Quilt 没有该 MC 版本的 loader |
| `NO_QUILT_PROFILE` | Quilt 版本没有该 MC 版本的 profile |

## 诊断输入

| Code | 含义 |
|---|---|
| `LOG_NOT_FOUND` | 日志文件不存在 |
| `BAD_LOG` | `logPath` 不是 `.log` / `.txt`，或不是文件 |
| `LOG_TOO_LARGE` | 日志超过上限（默认 20 MB），读盘前就拒绝 |
| `MODS_DIR_NOT_FOUND` | `modsDir` 不存在 |
| `BAD_MODS_DIR` | `modsDir` 不是目录 |
| `PATH_OUTSIDE_ALLOWED_ROOTS` | 路径（realpath 之后）不在允许读取的目录内 |

## 预检与网络

| Code | 含义 |
|---|---|
| `TARGET_NOT_FOUND` | 预检目标不存在 |
| `NETWORK_ERROR` | 下载或查询的网络失败；消息里带各源的原因 |
| `INTERNAL` | 边界兜底：不是 `BlockPilotError` 的异常被包成这个码 |

## DSH 适配层额外码

不在 core 注册表里，由 `integrations/dsh-blockpilot` 抛出；插件测试守着它们。

| Code | 含义 |
|---|---|
| `BAD_TARGET` | 预检目标不是目录 / `.mrpack` / CurseForge `.zip` |
| `NO_RESULT` | 工具执行结束但没有产出结果 |
| `PATH_OUTSIDE_ROOT` | 写操作越过实例根目录 |
| `WRITE_DISABLED` | 写工具被禁用（`allowWrite: false`） |
