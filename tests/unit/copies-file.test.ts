/** Copies of a model are never drawn from a light file that is torn (models/copiesFile.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { SOURCED_REGISTRY } from '../../src/museum/config/sourcedRegistry.generated'
import { copiesFile } from '../../src/museum/models/copiesFile'

it('the basket and the lantern are whole on every tier; the rest have their light file on Low', () => {
  for (const slug of ['ph-wicker-basket-01', 'ph-lantern-01']) for (const tier of ['low', 'medium', 'high', 'ultra'] as const) assert.equal(copiesFile(SOURCED_REGISTRY[slug], tier), SOURCED_REGISTRY[slug].url, `${slug}, ${tier}`)
  for (const slug of ['ph-ceramic-pot', 'ph-wooden-display-shelves-01']) {
    assert.equal(copiesFile(SOURCED_REGISTRY[slug], 'low'), SOURCED_REGISTRY[slug].lod1, slug)
    assert.equal(copiesFile(SOURCED_REGISTRY[slug], 'medium'), SOURCED_REGISTRY[slug].url, slug)
  }
})
