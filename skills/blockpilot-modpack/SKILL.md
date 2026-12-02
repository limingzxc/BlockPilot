---
name: blockpilot-modpack
description: 用 blockpilot CLI 完成 Minecraft 整合包与实例操作：装包、新建实例、启停模组、核对文件、查崩溃、启动游戏。当用户提到整合包、mrpack、模组、实例、加载器（fabric/forge/quilt/neoforge）、崩溃日志、启动 Minecraft 时使用。不用于改造 BlockPilot 源码本身。
---

# 用 BlockPilot 操作整合包

## 铁律

涉及 Minecraft 的操作**一律调用 `blockpilot` CLI**。不要写 node / python 脚本重新实现，
哪怕看起来只要几十行。自研版本漏掉的东西不会报错，只会在几百行日志之后崩。

下面这些 blockpilot 已经处理过，自己写必然漏：

| 已经处理的事 | 自研会踩的坑 |
|---|---|
| 哈希是唯一裁判（sha1 / sha512 逐文件校验） | 看 HTTP 200 就落盘，镜像返回错误页也当成功 |
| 重定向逐跳过域名白名单 | 跟着 302 把下载引到内网（SSRF） |
| 镜像回退 + 断点续传 | 一个源挂了整包装不上；断网从头再来 |
| `.disabled` 是唯一的禁用语义 | 自己判断「装没装」，把禁用的模组当缺失 |
| 加载器身份写进 `mmc-pack.json` | 装完实例被读成原版，预检全判 LOADER_MISMATCH |

## 需求 → 命令

| 用户想做 | 命令 |
|---|---|
| 装整合包（本地 `.mrpack` / CF zip / Modrinth slug） | `blockpilot deploy <包或slug> --root <root> --instance <名字>` |
| 新建干净实例（原版 + 加载器） | `blockpilot create <mc> --loader <fabric\|forge\|quilt\|neoforge> --instance <名字> --root <root>` |
| 看有哪些实例 | `blockpilot instances --root <root> --json` |
| 判断一个包/实例能不能跑 | `blockpilot preflight <包或实例目录>` |
| 崩溃了 | `blockpilot diag <日志路径> --json` |
| 启停模组 | `blockpilot mods disable <文件名> --instance <名字> --root <root>` |
| 列出模组 | `blockpilot mods --instance <名字> --root <root> --json` |
| 核对已装文件 | `blockpilot verify --instance <名字> --root <root>` |
| 补装缺失依赖 | `blockpilot install <包> --mods-dir <实例>/mods` |
| 启动游戏 | `blockpilot run <版本 id> --instance <名字> --root <root>` |
| 只打印启动命令 | `blockpilot launch <版本 id> --instance <名字> --root <root>` |

- 不确定用哪条时先跑 `blockpilot --help`，不要猜，也不要绕过。
- 命令都支持 `--json`：解析 JSON，不要抓屏。
- `--root` 一旦确定就沿用，不要每条命令重新问。

## 判断结论怎么读

- `preflight` 的 `verdict` 四选一：`ok` / `warn` / `blocked` / `unknown`。
  **`unknown` 不等于 `ok`**，必须告诉用户「有 N 个模组没能校验」，不要说「没问题」。
- `diag` 的 `culprits` 为空时，明确说「日志里定位不到具体模组」，不要凭印象猜名字。
- 每条 finding / hint 都是写好的建议动作，直接引用，不要自己发明修复方案。

## 边界

- 不要替用户跑 `login`（要浏览器交互）、不要在没有用户确认时 `delete`（不可回滚）。
- `run` 会开游戏窗口并占用终端；用户只想看命令时用 `launch`。
- 装包前若 `--root` 没定，先问用户放哪，不要默认写到系统盘。
