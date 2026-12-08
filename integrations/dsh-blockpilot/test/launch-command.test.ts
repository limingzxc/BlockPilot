import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import type { LaunchPlan } from 'blockpilot'
import { buildLaunchResponse } from '../src/tools/launch.js'
import { cleanup, tempRoot } from './helpers.js'

const posixShell =
  process.env.POSIX_SH_EXE ?? (process.platform === 'win32' ? undefined : '/bin/sh')
const powershellExe =
  process.env.PWSH_EXE ?? (process.platform === 'win32' ? 'pwsh.exe' : 'powershell')

for (const shell of ['powershell', 'posix'] as const) {
  test(`${shell} 启动命令保留含空格的参数、特殊字符和工作目录`, {
    skip:
      shell === 'powershell'
        ? process.platform !== 'win32'
        : posixShell === undefined || !existsSync(posixShell),
  }, () => {
    const root = tempRoot()
    try {
      const cwd = join(root, "中文 游戏's $data & files")
      mkdirSync(cwd)
      const script = join(cwd, 'argv probe.cjs')
      writeFileSync(
        script,
        'console.log(JSON.stringify({args:process.argv.slice(2),cwd:process.cwd()}))',
      )
      const args = [
        script,
        '-cp',
        '',
        'C:/My Games/a.jar;C:/My Games/b.jar',
        "player's $name ` & (test)",
      ]
      const plan: LaunchPlan = {
        java: process.execPath,
        args,
        cwd,
        mainClass: 'test.Main',
        versionId: 'test',
        mode: 'offline',
        playerName: 'Player',
        classpath: [],
        missing: [],
        assets: null,
        commandLine: '',
      }
      const response = buildLaunchResponse(plan, shell)
      const output =
        shell === 'powershell'
          ? execFileSync(
              powershellExe,
              [
                '-NoProfile',
                '-NonInteractive',
                '-EncodedCommand',
                Buffer.from(response.command, 'utf16le').toString('base64'),
              ],
              { encoding: 'utf8', windowsHide: true },
            )
          : execFileSync(posixShell ?? '/bin/sh', ['-c', response.command], { encoding: 'utf8' })
      assert.deepEqual(JSON.parse(output.trim()), {
        args: args.slice(1),
        cwd: realpathSync.native(cwd),
      })
      assert.deepEqual(response.args, args)
      assert.equal(response.shell, shell)
    } finally {
      cleanup(root)
    }
  })
}
