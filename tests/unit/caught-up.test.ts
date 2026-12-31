/** The wait for the graphics chip ends (effects/caughtUp.ts): it is asked patiently while it is only slow, and not for ever when it gives no sign at all. */
import assert from 'node:assert/strict'
import { it, mock } from 'node:test'
import type * as THREE from 'three'
import { caughtUp } from '../../src/museum/effects/caughtUp'

/** A chip that finishes its n-th piece `each` × (n + 1) ms after the beginning. */
function chip(clock: () => number, each: number) {
  let n = 0
  const c = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, UNSIGNALED: 4,
    fenceSync: () => ({ at: ++n * each }), flush() {}, deleteSync() {}, isContextLost: () => false,
    getSyncParameter: (s: { at: number }) => (clock() >= s.at ? 3 : 4),
  }
  return { getContext: () => c } as unknown as THREE.WebGLRenderer
}
async function waits(each: number, pieces: number) {
  mock.timers.enable({ apis: ['setTimeout'] })
  let now = 0
  const real = performance.now
  performance.now = () => now
  try {
    const gl = chip(() => now, each), took: number[] = []
    for (let i = 0; i < pieces; i++) {
      let over = false
      const from = now
      void caughtUp(gl).then(() => (over = true))
      for (let k = 0; !over && k < 1e6; k++) {
        await Promise.resolve()
        if (over) break
        now += 4
        mock.timers.tick(4)
        await Promise.resolve()
      }
      took.push(now - from)
    }
    return took
  } finally {
    performance.now = real
    mock.timers.reset()
  }
}

it('a chip that never gives a sign is asked for two minutes in all, and then no more', async () => {
  const took = await waits(Infinity, 40)
  assert.ok(took[0] >= 8000)
  assert.equal(took.at(-1), 0)
  const all = took.reduce((a, b) => a + b, 0)
  assert.ok(all >= 120000 && all < 130000, `${all}`)
})

it('a slow one is waited for at every piece, however long it takes in all', async () => {
  const took = await waits(12000, 40)
  assert.ok(took.every((ms) => ms > 0), took.join(' '))
})
