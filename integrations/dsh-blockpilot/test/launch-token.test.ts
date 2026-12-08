import assert from 'node:assert/strict'
import test from 'node:test'
import type { LaunchPlan } from 'blockpilot'
import { buildLaunchResponse } from '../src/tools/launch.js'

const SECRET = 'eyJhbGciOiJSUzI1NiJ9.secret-token-value'

function plan(overrides: Partial<LaunchPlan> = {}): LaunchPlan {
  return {
    java: '/usr/bin/java',
    mainClass: 'net.minecraft.client.main.Main',
    versionId: '1.20.1',
    mode: 'offline',
    playerName: 'Player',
    args: [
      '-Xmx2048m',
      '-cp',
      '/a.jar:/b.jar',
      'net.minecraft.client.main.Main',
      '--username',
      'Player',
    ],
    cwd: '/mc/instances/default',
    classpath: ['/a.jar', '/b.jar'],
    missing: [],
    assets: null,
    commandLine: '',
    ...overrides,
  }
}

test('离线模式的命令原样返回，不需要脱敏', () => {
  const out = buildLaunchResponse(plan())
  assert.equal(out.started, false)
  assert.equal(out.mode, 'offline')
  assert.equal(out.redacted, false)
  assert.ok(out.command.includes('--username Player'))
  assert.ok(!out.command.includes('***'))
})

test('在线模式的令牌在 command 与 args 里都被打码', () => {
  const out = buildLaunchResponse(
    plan({
      mode: 'online',
      playerName: 'Steve',
      args: ['-cp', '/a.jar', 'Main', '--accessToken', SECRET, '--uuid', 'abc'],
    }),
  )

  assert.equal(out.mode, 'online')
  assert.equal(out.redacted, true)
  // 关键断言：真令牌一个字符都不能出现在返回值里
  assert.ok(!out.command.includes(SECRET), 'command 里漏了真令牌')
  assert.ok(!out.args.some((a) => a.includes(SECRET)), 'args 里漏了真令牌')
  assert.ok(out.command.includes("--accessToken '***'"))
  assert.ok(out.args.includes('***'))
  // 脱敏只打令牌，其余参数必须原样保留，否则命令就没用了
  assert.ok(out.args.includes('--uuid'))
  assert.ok(out.args.includes('abc'))
})

test('返回值带 started=false，模型不会以为游戏已经跑起来了', () => {
  const out = buildLaunchResponse(plan())
  assert.equal(out.started, false)
  assert.ok(!('pid' in out), '不该有 pid：这个工具不启动进程')
})
