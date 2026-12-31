/** While somebody is held on foot the picture is drawn less often, but only where pictures are slow (effects/pace.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { median, pauseAfter } from '../../src/museum/effects/pace'

it('a machine that draws fast draws as ever, also with a halt among its pictures', () => {
  assert.equal(pauseAfter(median([16, 17, 16, 280, 16, 17, 900, 16, 17]), false), 0)
  assert.equal(pauseAfter(median([33, 40, 33, 33, 50, 33, 280, 33, 33]), true), 0)
})

it('a slow one draws about three a second while one looks round, and once a second while one only stands', () => {
  const gap = median([250, 270, 240, 90, 260, 250, 1500, 250, 260])
  assert.equal(gap, 250)
  assert.ok(gap + pauseAfter(gap, true) <= 334)
  assert.equal(gap + pauseAfter(gap, false), 1000)
  // where one picture alone takes longer than that, there is still time in between
  assert.ok(pauseAfter(900, true) > 0 && pauseAfter(1500, false) > 0)
  assert.equal(median([]), 0)
})
