/** After the graphics are lost the picture is built anew once, one level lower, for this visit only (utils/lostGraphics.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { useMuseum } from '../../src/museum/state/store'
import { levelAfterLoss } from '../../src/museum/utils/lostGraphics'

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
