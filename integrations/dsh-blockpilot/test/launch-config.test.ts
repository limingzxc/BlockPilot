import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { cleanup, loadPlugin, tempRoot } from './helpers.js'

test('config 保存的 Java、内存与 JVM 参数被 launch 采用；显式 Java 优先', async () => {
  const root = tempRoot()
  const plugin = await loadPlugin({ root, allowWrite: true })
  try {
    const versionDir = join(root, 'versions', '1.20.1')
    mkdirSync(versionDir, { recursive: true })
    writeFileSync(
      join(versionDir, '1.20.1.json'),
      JSON.stringify({
        id: '1.20.1',
        type: 'release',
        assets: '5',
        mainClass: 'test.Main',
        libraries: [],
      }),
    )
    const config = plugin.tools.find((tool) => tool.name === 'blockpilot_config')
    const launch = plugin.tools.find((tool) => tool.name === 'blockpilot_launch')
    assert.ok(config)
    assert.ok(launch)
    const exec = { signal: new AbortController().signal }
    await config.execute(
      { javaPath: process.execPath, memoryMiB: 3072, jvmArgs: ['-Dtest=two words'] },
      exec,
    )
    const result = (await launch.execute({ versionId: '1.20.1' }, exec)) as {
      java: string
      args: string[]
    }
    assert.equal(result.java, process.execPath)
    assert.ok(result.args.includes('-Xmx3072M'))
    assert.ok(result.args.includes('-Dtest=two words'))

    const missingJava = join(root, 'missing-java')
    await config.execute({ javaPath: missingJava }, exec)
    await assert.rejects(launch.execute({ versionId: '1.20.1' }, exec), /指定的 Java 不存在/)
    const explicit = (await launch.execute(
      { versionId: '1.20.1', java: process.execPath },
      exec,
    )) as { java: string }
    assert.equal(explicit.java, process.execPath)
  } finally {
    await plugin.fiber.dispose()
    cleanup(root)
  }
})
