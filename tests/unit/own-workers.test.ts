/** Each kind of worker has an address of its own (utils/ownWorkers.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { ownAddress } from '../../src/museum/utils/ownWorkers'

it('tells two kinds apart before the #, gives one kind the same address each time, and leaves others alone', () => {
  const file = 'https://a.example/_next/static/chunks/turbopack-worker-1.js', of = (what: string) => String(ownAddress(`${file}#params=${what}`))
  const [a, b] = [of('["a.js"]'), of('["b.js"]')]
  assert.notEqual(a.split('#')[0], b.split('#')[0])
  assert.equal(a, of('["a.js"]'))
  assert.ok(a.startsWith(`${file}?w=`) && a.endsWith('#params=["a.js"]'))
  assert.equal(ownAddress('blob:https://a.example/1'), 'blob:https://a.example/1')
})
