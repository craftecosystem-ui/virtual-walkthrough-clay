/** A room comes into the picture when it has been drawn once, and nobody waits for one that will not come (effects/roomReady.ts, effects/portions.ts). */
import assert from 'node:assert/strict'
import { it, mock } from 'node:test'
import { allReady, awaitedRooms, awaitRooms, isHeld, isRoomReady, nothingReady, roomsReady, stillComing } from '../../src/museum/effects/roomReady'
import { portions } from '../../src/museum/effects/portions'

it('a room is ready when it has been drawn, all are when nothing more will come, and none is in a new scene', () => {
  nothingReady()
  assert.equal(isRoomReady('inner'), false)
  roomsReady(['inner', 'annex'])
  assert.equal(isRoomReady('inner'), true)
  assert.equal(isRoomReady('ring-a'), false)
  allReady()
  assert.equal(isRoomReady('ring-a'), true)
  nothingReady()
  assert.equal(isRoomReady('inner'), false)
})

it('one waits only for what is not ready, and no longer than that', () => {
  nothingReady()
  roomsReady(['annex'])
  awaitRooms(['annex'])
  assert.deepEqual(awaitedRooms(), [])
  awaitRooms(['annex', 'inner', 'ring-a'])
  assert.deepEqual(awaitedRooms(), ['inner', 'ring-a'])
  roomsReady(['inner'])
  assert.deepEqual(awaitedRooms(), ['ring-a'])
  allReady()
  assert.deepEqual(awaitedRooms(), [])
  nothingReady()
})

it('somebody on foot is held until the last of the rooms is ready, and only then goes on', () => {
  nothingReady()
  awaitRooms(['inner', 'ring-a'], true)
  assert.equal(isHeld(), true)
  roomsReady(['inner'])
  assert.equal(isHeld(), true)
  roomsReady(['ring-a'])
  assert.equal(isHeld(), false)
  // set down elsewhere meanwhile: behind the veil
  awaitRooms(['shop'], true)
  awaitRooms(['shop'])
  assert.equal(isHeld(), false)
  assert.deepEqual(awaitedRooms(), ['shop'])
  nothingReady()
})

it('whoever waits goes on waiting while something still comes, and not much longer than that', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  nothingReady()
  awaitRooms(['shop'])
  for (let i = 0; i < 5; i++) {
    mock.timers.tick(40000)
    stillComing()
    assert.deepEqual(awaitedRooms(), ['shop'])
  }
  mock.timers.tick(45001)
  assert.deepEqual(awaitedRooms(), [])
  mock.timers.reset()
  nothingReady()
})

it('no portion carries more than it may, unless one thing alone does, and nothing is left out', () => {
  const things = [5, 1, 1, 9, 0, 0, 0, 0, 0, 2].map((bytes, n) => ({ n, bytes }))
  const cut = portions(things, (t) => t.bytes, 6, 4)
  assert.deepEqual(cut.flat().map((t) => t.n), things.map((t) => t.n))
  for (const p of cut) assert.ok(p.length <= 4 && (p.length === 1 || p.reduce((s, t) => s + t.bytes, 0) <= 6))
  assert.deepEqual(portions([], () => 1, 6, 4), [])
})
