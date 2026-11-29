import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { apply, Config, inject, name } from '../src/index.js'

export interface RegisteredTool {
  name: string
  execute: (args: unknown, exec: unknown) => Promise<unknown>
  output: { render: (args: unknown, value: unknown) => { type: string; text: string }[] }
}

export interface LoadedPlugin {
  ctx: Context
  tools: RegisteredTool[]
  fiber: { dispose(): Promise<void> }
}

/** 用真实 Cordis 上下文装载插件；tools 服务由测试提供，其余服务可选注入。 */
export async function loadPlugin(
  config: Record<string, unknown>,
  services: Record<string, unknown> = {},
): Promise<LoadedPlugin> {
  const tools: RegisteredTool[] = []
  const ctx = new Context()
  ctx.provide('tools', {
    register: (definition: RegisteredTool) => {
      tools.push(definition)
    },
  })
  for (const [key, value] of Object.entries(services)) {
    ctx.provide(key, value)
  }
  const fiber = await ctx.plugin({ name, inject, apply, Config }, config)
  return { ctx, tools, fiber }
}

export function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), 'blockpilot-dsh-'))
}

/** 造一个最小实例目录：instances/<instance>/{mods,logs}。 */
export function makeInstance(root: string, instance = 'default'): string {
  const gameDir = join(root, 'instances', instance)
  mkdirSync(join(gameDir, 'mods'), { recursive: true })
  mkdirSync(join(gameDir, 'logs'), { recursive: true })
  return gameDir
}

export function writeLog(dir: string, name: string, text: string): string {
  const path = join(dir, name)
  writeFileSync(path, text)
  return path
}

export function cleanup(root: string): void {
  rmSync(root, { recursive: true, force: true })
}
