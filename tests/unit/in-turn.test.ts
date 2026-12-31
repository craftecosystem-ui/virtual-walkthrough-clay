/** The scene is put up part by part, and long work takes its breaths (utils/breath.ts, utils/inTurn.tsx). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { it } from 'node:test'
import { breath, breathing, onceUp, puttingUp } from '../../src/museum/utils/breath'

it('gives each a turn of its own, in the order in which they asked', async () => {
  const seen: string[] = []
  let tasks = 0
  const one = async (n: string) => {
    for (let k = 0; k < 2; k++) {
      await breath()
      seen.push(`${n}${k}`)
      setTimeout(() => tasks++)
    }
  }
  const all = Promise.all([one('a'), one('b')])
  assert.ok(breathing())
  await all
  assert.deepEqual(seen, ['a0', 'b0', 'a1', 'b1'])
  assert.ok(tasks >= 2, 'the page was free in between')
  assert.ok(!breathing())
})

it('hands out what arrives while the scene is put up only when all of it is up, in order', () => {
  const seen: number[] = []
  onceUp(() => seen.push(1))
  puttingUp(true)
  onceUp(() => seen.push(2))
  onceUp(() => seen.push(3))
  assert.deepEqual(seen, [1])
  puttingUp(false)
  assert.deepEqual(seen, [1, 2, 3])
})

it('begins the programs only when every part is up', () => {
  assert.match(fs.readFileSync('src/museum/effects/Precompile.tsx', 'utf8'), /looks = !mounted \|\|/)
})
