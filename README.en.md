<div align="center">

# BlockPilot

A command-line Minecraft launcher core for installing modpacks, checking compatibility, launching the game, and tracing crashes to mods.

[![npm](https://img.shields.io/npm/v/blockpilot?logo=npm&color=cb3837)](https://www.npmjs.com/package/blockpilot)
[![CI](https://github.com/limingzxc/BlockPilot/actions/workflows/ci.yml/badge.svg)](https://github.com/limingzxc/BlockPilot/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/Node-%E2%89%A522.19-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Status](https://img.shields.io/badge/status-alpha-orange)](#status)

[English](README.en.md) · [简体中文](README.md)

[Install](#install) · [Quick start](#quick-start) · [Commands](#commands) · [Sign-in](#sign-in) · [Integrations](#integrations) · [Status](#status) · [Development](#development)

</div>

BlockPilot has no GUI: every operation is a command. It is a reference implementation that defines interfaces and layers for installing, checking, launching, and diagnosing Minecraft instances; it prioritizes those boundaries over feature count.

- **Install:** `.mrpack` and CurseForge `.zip` modpacks, using the versions and loaders declared by each pack
- **Check:** dependencies, Java, assets, and version compatibility; report only conclusions supported by evidence
- **Launch:** build and execute the game command; you manage account tokens
- **Diagnose:** attribute crash stacks to specific mods and show the supporting evidence

## Install

Requires Node.js 22.19 or later (`undici` 8 sets this minimum).

```bash
npm install -g blockpilot
blockpilot --help   # Exit code 0 means the CLI is ready
```

The default data directory is `%APPDATA%\BlockPilot` on Windows, `~/Library/Application Support/BlockPilot` on macOS, and `~/.local/share/blockpilot` on Linux. Set `--root` to choose another location; instances, assets, and Java installations are stored under that root. When using the installation skill with an AI assistant, it asks you to choose a directory first. The CLI itself uses the default unless you pass `--root`.

To build from source, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Quick start

After installing the [`blockpilot-modpack` skill](skills/blockpilot-modpack/SKILL.md) in your AI client, you can ask it to run each task. Otherwise, use the equivalent commands shown below.

**Install and launch a modpack**

```text
Install the Fabulously Optimized modpack for me.
```

The equivalent commands are `blockpilot deploy fabulously-optimized --root D:/mc --instance fo`, followed by `blockpilot run --root D:/mc --instance fo`.

**Check a pack before installing it**

```text
Can this pack run? ~/Downloads/MyPack.mrpack
```

Equivalent command: `blockpilot preflight ~/Downloads/MyPack.mrpack`. You can also check an installed instance offline: `blockpilot preflight D:/mc/instances/fo`.

Preflight returns one of four verdicts: `ok` (no issues found), `warn` (can run, with risks), `blocked` (cannot run), or `unknown` (some mods could not be checked, so the result is inconclusive). `unknown` does not mean `ok`. Some mods bundle their dependencies inside their own JARs; preflight cannot always detect these, so it warns instead of marking the instance `blocked`.

**Install missing dependencies**

```text
Install the missing mods for the fo instance.
```

Equivalent command: `blockpilot install ~/Downloads/MyPack.mrpack --mods-dir D:/mc/instances/fo/mods`. Each item in the plan includes a confidence level. `unverified` means the pack does not list the mod, but another mod may already bundle it; these items are skipped by default. Add `--include-unverified` to install them anyway.

**Install missing game assets**

```text
Install the assets for Minecraft 1.21.1 under D:/mc.
```

Minecraft 1.19 and later need assets (about 600 MB); missing assets can cause a crash at the title screen. Equivalent command: `blockpilot assets 1.21.1 --root D:/mc`.

**Diagnose a crash**

```text
Why did the fo instance crash?
```

Equivalent command: `blockpilot diag --root D:/mc`. It reads recent logs and reports the likely cause, relevant code locations, and suspected mods ranked by evidence. It says when it cannot identify a mod instead of guessing. Use `blockpilot logs` to find older logs.

## Commands

| Command | Purpose |
|---|---|
| `deploy <pack\|slug>` | Install a local `.mrpack` / CurseForge zip or a Modrinth project slug |
| `create <mc>` | Create an instance with vanilla Minecraft and a loader (`--loader`, vanilla by default) |
| `instances` | List instances, versions, loaders, mod counts, and deployment status |
| `verify` | Check installed files against `.blockpilot/lock.json` for missing files and hash mismatches |
| `update` | Check or apply mod updates from the lock file; `--loader` upgrades the loader |
| `config` | View or change an instance's default memory, Java, and JVM arguments |
| `mods` | List mods; `mods enable` / `mods disable <name...>` to enable or disable them |
| `delete <instance>` | Delete an instance directory; requires `--yes`; unavailable in MCP and DSH |
| `clone <from> <to>` | Copy an instance, including native libraries; skips saves, logs, and crash reports |
| `run [version id]` | Launch the game; `--dir` can adopt an existing `.minecraft` directory from the official launcher or HMCL |
| `launch [version id]` | Print the launch command without running it; `--dir` works as above |
| `preflight <pack or directory>` | Check whether a pack or instance can run |
| `install <pack>` | Build and execute a plan to install missing dependencies |
| `setup <mc>` | Install vanilla Minecraft |
| `assets <mc>` | Install game assets |
| `java [install <major>]` | List available Java versions or install one |
| `fabric <mc>` | Install Fabric / Legacy Fabric |
| `quilt <mc>` | Install Quilt |
| `forge <mc>` | Install Forge |
| `neoforge <mc>` | Install NeoForge |
| `login` | Sign in with a Microsoft account |
| `accounts` | List saved accounts |
| `logs` | List session logs |
| `diag` | Diagnose a crash |

For all arguments and defaults, run `blockpilot --help`. Common options:

| Option | Purpose |
|---|---|
| `--root` | Data directory for instances, assets, and Java |
| `--dir` | Let `launch` / `run` use an existing instance directory in place, without moving files |
| `--china` | Prefer mirrors; automatically fall back to official sources on failure |
| `--proxy` | Download through the specified proxy |
| `--memory` | Launch memory in MB (512–65536) |
| `-v, --version` | Print only the version number, for scripts |
| `--events` | Emit an NDJSON event stream for automation, without mixing in human-readable output |

`deploy` also accepts `--allow-host` to permit downloads from additional hosts listed by a modpack, and `--overwrite-overrides` to replace configuration files you changed. By default, changed overrides are preserved on redeployment.

## Sign-in

Single-player and offline modpacks do not require sign-in. Playing on an authenticated server requires a Microsoft account:

```bash
blockpilot login --root D:/mc
```

The CLI displays a URL and a short code. Enter the code in your browser; your password is submitted only to Microsoft's page and never passes through BlockPilot. `run` uses the saved account by default and refreshes expired credentials automatically. Sign in again only if the credentials become invalid, for example after a password change, revocation, or 90 days without use.

BlockPilot includes its own Microsoft application registration, so you do not need to create one in Azure. Microsoft requires third-party launchers to pass Mojang review before they can sign in to licensed accounts. Until approval, `login` stops at the final step with `MC_APP_NOT_ALLOWLISTED` and an application link. Retrying will not fix this approval issue.

<details>
<summary>Use your own Azure application</summary>

1. In [portal.azure.com](https://portal.azure.com), create an app registration that supports all Microsoft account types.
2. Under Authentication, enable public client flows.
3. Under API permissions, add the delegated `XboxLive.signin` permission.
4. Pass the ID with `blockpilot login --client-id <id>` or set `BLOCKPILOT_CLIENT_ID=<id>`.

Do not reuse the official launcher’s or another launcher’s application ID; that would impersonate it. See ADR-0039.

</details>

## Integrations

### MCP

BlockPilot provides three read-only MCP tools: `preflight_modpack`, `diagnose_crash`, and `list_instances`. MCP does not expose disk writes or game launches; those actions cannot be undone and MCP has no approval mechanism.

```json
{
  "mcpServers": {
    "blockpilot": {
      "command": "node",
      "args": ["<npm root -g>/blockpilot/dist/mcp/server.js"],
      "env": { "BLOCKPILOT_ALLOWED_ROOTS": "D:\\Games" }
    }
  }
}
```

`diagnose_crash` reads only `.log` and `.txt` files, up to 20 MB each. When `BLOCKPILOT_ALLOWED_ROOTS` is set, it can read only files under those directories (separate multiple roots with the platform's path delimiter). Without it, only the extension and size limits apply. For a source build, point to the repository's `dist/mcp/server.js` instead.

### DSH plugin (optional)

The adapter in `integrations/dsh-blockpilot` exposes preflight, diagnosis, deployment, instance creation, and other operations as DeepSeek Harness (DSH) tools. It currently has 10 read-only tools and 9 tools that can write to disk.

Use it when you need per-tool approvals, background jobs, or a client that cannot run the CLI. Otherwise, the CLI or MCP integration is sufficient.

```bash
dsh plugin add dsh-blockpilot                                           # Install from npm
dsh plugin --profile blockpilot-dev add ./integrations/dsh-blockpilot   # Local development
```

Write-capable tools are disabled by default. Enable `allowWrite` in the configuration and approve each operation. `run`, `login`, and `delete` are never exposed. See the [DSH plugin README](integrations/dsh-blockpilot/README.md) for the tool list.

### Use as a library

```ts
import { createPreflight, Op, resolveLayout } from 'blockpilot'
```

The package exports core capabilities for preflight, diagnosis, layout resolution, error types, and content-source interfaces.

## Programmatic use

`preflight --json` and `diag --json` return structured results. The global `--events` flag emits an NDJSON event stream for automation.

Exit codes: `0` means success (including cases where some mods could not be verified), `1` means an argument or environment error, and `2` means a problem was found.

`install` exit codes describe only the installation result: `0` means nothing needed installing or all installs succeeded; `2` means one or more files failed. Preflight verdicts do not affect this exit code. Read `preflight --json` to branch on a verdict.

## Status

- Linux and macOS have not been verified end to end; CI runs tests, but the game has not been launched on those platforms.
- BlockPilot does not automatically choose the “best” mod version. Mod metadata often has no version range, so BlockPilot does not guess.
- A GUI is not planned.
- Human-readable CLI output is currently primarily in Chinese; the command names, machine-readable codes, and JSON field names are stable.

Real modpack and crash-log test records are in [docs/testing/](docs/testing/).

## Development

```bash
npm test      # Offline unit tests
npm run e2e   # Integration tests; T0 + T1 by default
```

| Directory | Contents |
|---|---|
| `src/` | CLI and core: deployment, preflight, dependency installation, launch, and diagnosis |
| `skills/` | Agent skills for installation and daily task-to-command mapping |
| `integrations/` | DSH plugin adapter |
| `docs/adr/` | Architecture decision records |
| `docs/testing/` | Reports from tests with real modpacks and crash logs |

See [CONTRIBUTING.md](CONTRIBUTING.md) for contributor guidelines and [GLOSSARY.md](GLOSSARY.md) for project terminology.

## License

MIT; see [LICENSE](LICENSE). The bundled BMCLAPI and MCIM mirrors are used under their respective terms, and BlockPilot prints the source of downloaded assets when a download finishes.
