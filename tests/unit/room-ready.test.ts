/** The veil waits for a room's first draw, and never for one that will not come (effects/roomReady.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { allReady, isRoomReady, nothingReady, roomsReady, wantedRoom, wantRoom } from '../../src/museum/effects/roomReady'

it('a room is ready when it has been drawn, all are when nothing more will come, and none is in a new scene', () => {
  nothingReady()
  assert.equal(isRoomReady('inner'), false)
  assert.equal(isRoomReady(undefined), true, 'outside every room there is nothing to wait for')
  roomsReady(['inner', 'annex'])
  assert.equal(isRoomReady('inner'), true)
  assert.equal(isRoomReady('ring-a'), false)
  allReady()
  assert.equal(isRoomReady('ring-a'), true)
  nothingReady()
  assert.equal(isRoomReady('inner'), false)
})

it('one room at a time is wanted', () => {
  wantRoom('inner')
  assert.equal(wantedRoom(), 'inner')
  wantRoom('ring-a')
  assert.equal(wantedRoom(), 'ring-a')
  wantRoom(null)
  assert.equal(wantedRoom(), null)
})
