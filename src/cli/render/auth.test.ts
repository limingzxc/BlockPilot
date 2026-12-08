import assert from 'node:assert/strict'
import test from 'node:test'
import { renderOfflineNameWarning } from './auth.js'

test('合法离线用户名不警告；空串、过长及非法字符会警告', (t) => {
  const output: string[] = []
  t.mock.method(process.stderr, 'write', (chunk: string | Uint8Array) => {
    output.push(String(chunk))
    return true
  })
  for (const name of ['Player', 'Steve', 'a_1', 'x'.repeat(16)]) renderOfflineNameWarning(name)
  assert.equal(output.length, 0)
  for (const name of ['', 'x'.repeat(17), 'a b', '玩家']) {
    renderOfflineNameWarning(name)
    assert.ok(output.pop()?.includes('不符合规则'))
  }
})
