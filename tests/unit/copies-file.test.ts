/** Copies of a model are never drawn from a light file that is torn (models/copiesFile.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { SOURCED_REGISTRY } from '../../src/museum/config/sourcedRegistry.generated'
import { copiesFile, fullWithin } from '../../src/museum/models/copiesFile'

it('the basket and the lantern are whole on every tier; the rest have their light file on Low', () => {
  for (const slug of ['ph-wicker-basket-01', 'ph-lantern-01']) for (const tier of ['low', 'medium', 'high', 'ultra'] as const) assert.equal(copiesFile(SOURCED_REGISTRY[slug], tier), SOURCED_REGISTRY[slug].url, `${slug}, ${tier}`)
  for (const slug of ['ph-ceramic-pot', 'ph-wooden-display-shelves-01']) {
    assert.equal(copiesFile(SOURCED_REGISTRY[slug], 'low'), SOURCED_REGISTRY[slug].lod1, slug)
    assert.equal(copiesFile(SOURCED_REGISTRY[slug], 'medium'), SOURCED_REGISTRY[slug].url, slug)
  }
})
it('a work whose light file is worn is shown whole from near on Low too, and no other', () => {
  for (const slug of ['sf-sanni-mask', 'sf-ypm-apkallu-plaque', 'hm-tripartite-bowl-food-vessel']) assert.equal(fullWithin(SOURCED_REGISTRY[slug], 'low', 0.3), fullWithin(SOURCED_REGISTRY[slug], 'medium', 0.3), slug)
  assert.ok(fullWithin(SOURCED_REGISTRY['sf-sanni-mask'], 'low', 0.3) >= 5)
  assert.equal(fullWithin(SOURCED_REGISTRY['sf-haniwa-horse'], 'low', 0.3), 0)
})
