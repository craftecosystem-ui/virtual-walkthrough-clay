/** After the graphics are lost the picture is built anew once, one level lower, for this visit only (utils/lostGraphics.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { useMuseum } from '../../src/museum/state/store'
import { graphicsBack, LATER, levelAfterLoss, SOON } from '../../src/museum/utils/lostGraphics'

it('goes one level down, stays on Low, and gives up the second time', () => {
  assert.equal(levelAfterLoss('ultra', false), 'high')
  assert.equal(levelAfterLoss('high', false), 'medium')
  assert.equal(levelAfterLoss('low', false), 'low')
  assert.equal(levelAfterLoss('medium', true), null)
})

it('in one step, holds the picture until it is ready, and leaves the choice of the visitor alone', () => {
  const kept: string[] = []
  const g = globalThis as { localStorage?: unknown }
  const before = g.localStorage
  g.localStorage = { getItem: () => null, setItem: (k: string) => kept.push(k) }
  try {
    useMuseum.setState({ quality: 'high', tier: 'high', sceneCompiled: true, rebuilt: false })
    let steps = 0
    const stop = useMuseum.subscribe(() => steps++)
    useMuseum.getState().rebuildAt('medium')
    stop()
    const { quality, tier, sceneCompiled, rebuilt } = useMuseum.getState()
    assert.deepEqual({ quality, tier, sceneCompiled, rebuilt, steps, kept }, { quality: 'high', tier: 'medium', sceneCompiled: false, rebuilt: true, steps: 1, kept: [] })
  } finally {
    g.localStorage = before
  }
})

it('graphics refused at first are asked for again, with growing pauses, and no longer than anybody wants them', async () => {
  const waited: number[] = [], wait = async (ms: number) => void waited.push(ms)
  const after = (n: number) => () => n-- <= 0
  assert.equal(await graphicsBack(after(2), () => true, SOON, wait), true)
  assert.deepEqual(waited, SOON.slice(0, 3))
  assert.equal(await graphicsBack(() => false, () => true, SOON, wait), false)
  assert.equal(await graphicsBack(() => true, () => false, SOON, wait), false)
  assert.ok(SOON.every((ms, i) => !i || ms > SOON[i - 1]))
  // the door would open by itself after 40 s of silence; the notice has to come first, and what follows has to outlast Chrome's two minutes
  assert.ok(SOON.reduce((a, b) => a + b) < 40000)
  assert.ok(LATER.reduce((a, b) => a + b) > 120000)
})
