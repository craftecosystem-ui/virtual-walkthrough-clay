/** Copies of a model are never drawn from a light file that is torn (models/copiesFile.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { SOURCED_REGISTRY } from '../../src/museum/config/sourcedRegistry.generated'
import { copiesFile, fullWithin, nearestWhole } from '../../src/museum/models/copiesFile'

it('the basket and the lantern are whole on every tier; the rest have their light file on Low', () => {
  for (const slug of ['ph-wicker-basket-01', 'ph-lantern-01']) for (const tier of ['low', 'medium', 'high', 'ultra'] as const) assert.equal(copiesFile(SOURCED_REGISTRY[slug], tier), SOURCED_REGISTRY[slug].url, `${slug}, ${tier}`)
  for (const slug of ['ph-ceramic-pot', 'ph-wooden-display-shelves-01']) {
    assert.equal(copiesFile(SOURCED_REGISTRY[slug], 'low'), SOURCED_REGISTRY[slug].lod1, slug)
    assert.equal(copiesFile(SOURCED_REGISTRY[slug], 'medium'), SOURCED_REGISTRY[slug].url, slug)
  }
})
it('on Low the labelled works show their full file from as near as on Medium, and no others', () => {
  assert.equal(fullWithin('low', 0.3, true), fullWithin('medium', 0.3, true))
  assert.ok(fullWithin('low', 0.3, true) >= 5)
  assert.equal(fullWithin('low', 0.3, false), 0)
})
it('on Low the nearest come first, up to the limit, and one that is shown whole does not flicker at its edge', () => {
  const at = (id: string, d: number, more = 100) => ({ id, d, within: 5, more })
  assert.deepEqual([...nearestWhole([at('c', 3), at('a', 1), at('far', 5.2), at('b', 2)], new Set(), 250)], ['a', 'b'])
  assert.deepEqual([...nearestWhole([at('a', 1), at('heavy', 2, 200), at('c', 3)], new Set(), 250)], ['a', 'c'], 'one too heavy keeps no other from being whole')
  assert.deepEqual([...nearestWhole([at('b', 2), at('c', 1.9)], new Set(['b']), 150)], ['b'])
  assert.deepEqual([...nearestWhole([at('b', 2), at('c', 0.9)], new Set(['b']), 150)], ['c'])
  assert.deepEqual([...nearestWhole([at('far', 5.2)], new Set(['far']), 250)], ['far'])
})
