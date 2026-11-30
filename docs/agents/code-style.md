# 代码风格

命名与注释的口径来自 Google TS Style Guide，实际执行的规则写在这里，仓库内不保存离线副本；
格式与 lint 交给 Biome，类型交给 tsc，命名与配置一致性由守卫测试守着。本文只写**门禁
兜不住、需要人或 AI 判断的**部分。

## 基线

| 方面 | 谁管 | 在哪 |
|---|---|---|
| 缩进、引号、`any`、非空断言、import 排序 | Biome | `biome.json`，`npm run lint` |
| null、可选属性、索引访问、未使用的变量 | tsc `strict` 家族 | `tsconfig.json`，`npm run typecheck` |
| 文件名、声明大小写、缩写写法 | 守卫测试 | `scripts/naming.test.ts` |
| 编辑器保存行为 | EditorConfig | `.editorconfig`，由 `scripts/style-config.test.ts` 守着 |

提交前：`npm run check`。

## 代码长什么样

### 文件与命名

- 文件名 kebab-case，只用 `-`
- 测试文件与被测模块同名并置：`lock.ts` ↔ `lock.test.ts`，理由见 ADR-0051
- 例外只有两处，登记在 `scripts/naming.test.ts`：`localDeps.ts`（ADR-0048 引用过该路径）、
  `Op`（README 里的公共 API）
- 函数用动词开头：`create*` 装配、`read*` 解析、`resolve*` 推目标、`pick*` 选一个、
  `is*` / `as*` 收窄、`assert*` 守卫
- 变量与函数 camelCase，类型、接口、类 PascalCase，模块级常量表 SCREAMING_SNAKE；
  接口不加 `I` 前缀，标识符不用 `_` 前后缀
- 缩写当单词写：`fooUrl` 而不是 `fooURL`
- 事件码 `域.动作`（`deploy.ok`），域 = `src/core/events/<域>.ts`

### 线上协议字段不转大小写

`grant_type`、`project_id`、`auth_player_name`、`x86_64` 保持对端写法。内部类型一律 camelCase，
转换只在读入的那一层发生（`readPackFile`、`msa.ts`）。多一层映射就多一个漏字段的机会，
而漏字段的表现是「请求 400，类型检查全绿」。

### 注释

| 形式 | 用在哪 | 写什么 |
|---|---|---|
| `/** */` 文件头 | 模块第一行 | 为什么存在、边界在哪、不做什么 |
| `/** */` 符号上 | 导出的函数与类型 | 前置条件、失败方式、单位——只在签名看不出来时 |
| `//` | 函数体内 | 为什么这么写，尤其是看起来可以更简单的写法 |

- 不复述签名；不写变更史（进 ADR 或提交信息）；注释掉的代码直接删
- 不写 `TODO`：要么开 issue，要么当场删
- `@param` 只在参数属性上用，普通函数写正文
- 中文注释配英文标识符
- 判断标准：删掉它，半年后的人会不会重新做错？

## 改动要带什么

- **测试**：改 `core/` 就带一条单测——并置、`node:test`、不联网、秒级；CLI 表面归
  `scripts/e2e.ts` 黑盒
- **注册表**：新事件码进 `events/<域>.ts` + `payloads.ts`；新 Finding 进 `FINDING_CODES` +
  `docs/finding-codes.md`；新稳定错误码进 `src/core/error-codes.ts` + `docs/agents/error-codes.md`
  （`error-codes.test.ts` 对照源码与文档）；新命令进 `COMMANDS` + README 命令表。typecheck 会
  指出漏掉的 switch
- **领域词**：以 `GLOSSARY.md` 为准；造新词先改它
- **输出边界**：`src/core/**` 不写 `console.*`，状态变化只能变成 `OpEvent`

## 与 Google TS Style Guide 的取舍

上游开头自己说了：这份指南是给「要导入 Google 的代码」写的，外部环境未必适用。命名与注释
沿袭它的口径，但只取这两节；格式一律听 Biome 的。以下几处与上游不同：

- **`any` 是 error**（上游：consider not，可带注释抑制）。全仓 0 处，规则零代价；
  而抑制注释会被当范例抄走
- **生产代码禁 `!`**（上游：有理由即可）。`noUncheckedIndexedAccess` 开着，`!` 是最省事的
  绕过方式；测试豁免，4 处都在刚构造完的数据上取值
- **顶层导出不强制 JSDoc**（上游：标题要求全覆盖）。当前 49%，补齐的多是「返回 X」——
  正是上游正文自己禁止的写法
- **不写分号**（上游：禁止依赖 ASI，每条语句必须以 `;` 结尾）。仓库配的是
  `semicolons: "asNeeded"`，全仓 0 行以分号结尾。这一条只落在格式层，命名与注释仍按上游口径
