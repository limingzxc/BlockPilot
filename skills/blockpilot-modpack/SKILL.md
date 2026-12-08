---
name: blockpilot-modpack
description: 用 blockpilot CLI 完成 Minecraft 整合包与实例操作：装包、新建实例、启停模组、核对文件、查崩溃、启动游戏。当用户提到整合包、mrpack、模组、实例、加载器（fabric/forge/quilt/neoforge）、崩溃日志、启动 Minecraft 时使用。不用于改造 BlockPilot 源码本身。
---

# 用 BlockPilot 操作整合包

Minecraft 相关操作一律调用 `blockpilot` CLI，不要写 node / python 脚本重新实现。下面这些 blockpilot 已经处理，自己写容易漏：

| 已经处理 | 自己写容易漏 |
|---|---|
| 每个文件校验 sha1 / sha512 | 只看 HTTP 200 就落盘，镜像返回错误页也算成功 |
| 重定向逐跳校验域名白名单 | 跟着 302 跳到内网地址（SSRF） |
| 镜像回退、断点续传 | 一个源挂了整包装不上；断网从头下 |
| `.disabled` 是唯一的禁用语义 | 把禁用的模组当成缺失 |
| 加载器身份写进 `mmc-pack.json` | 实例被读成原版，预检全判 LOADER_MISMATCH |

## 需求 → 命令

| 用户想做 | 命令 |
|---|---|
| 装整合包（本地 `.mrpack` / CF zip / Modrinth slug） | `blockpilot deploy <包或slug> --root <root> --instance <名字>` |
| 新建干净实例（原版 + 加载器） | `blockpilot create <mc> --loader <fabric\|forge\|quilt\|neoforge> --instance <名字> --root <root>` |
| 看有哪些实例 | `blockpilot instances --root <root> --json` |
| 判断一个包/实例能不能跑 | `blockpilot preflight <包或实例目录>` |
| 崩溃了 | `blockpilot diag --file <日志路径> --json` |
| 启停模组 | `blockpilot mods disable <文件名> --instance <名字> --root <root>` |
| 列出模组 | `blockpilot mods --instance <名字> --root <root> --json` |
| 核对已装文件 | `blockpilot verify --instance <名字> --root <root>` |
| 补装缺失依赖 | `blockpilot install <包> --mods-dir <实例>/mods` |
| 启动游戏 | `blockpilot run <版本 id> --instance <名字> --root <root>` |
| 只打印启动命令 | `blockpilot launch <版本 id> --instance <名字> --root <root>` |

- 不确定用哪条先跑 `blockpilot --help`。
- 结构化输出先查 `blockpilot <命令> --help`：支持 `--json` 时解析 JSON；启动命令等操作使用 `--events` 读取逐行 JSON 事件。
- `--root` 确定后沿用，不要每条命令重新问。

## 判断结论

- `preflight` 的 `verdict` 有四种：`ok` / `warn` / `blocked` / `unknown`。`unknown` 不等于 `ok`，要告诉用户「有 N 个模组没能校验」。
- `diag` 的 `culprits` 为空时，说「日志里定位不到具体模组」，不要猜名字。
- finding 与 hint 是写好的建议动作，直接引用。

## 边界

- 不替用户跑 `login`（需要浏览器交互）；没有用户确认不跑 `delete`（不可回滚）。
- `run` 会开游戏窗口并占用终端，用户只想看命令时用 `launch`。
- `--root` 没定时先问用户，不要默认写到系统盘。
