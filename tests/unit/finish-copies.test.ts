/** A labelled scan draws with its own copy of its clay finish (models/GLTFModel.tsx). It gets the same three maps as the finish itself, whichever comes first, the shape or the maps: once a copy made too early kept its stand-ins, and one and the same work looked pale and flat on some visits. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { it, mock } from 'node:test'
import * as THREE from 'three'
import { copyOfFinish, sourcedFinishMaterial } from '../../src/museum/materials/sourcedFinish'

const coming = new Map<string, () => void>()
mock.method(THREE.TextureLoader.prototype, 'load', (url: string, done: (t: THREE.Texture) => void) => {
  const t = new THREE.Texture()
  t.name = url
  coming.set(url, () => done(t))
  return t
})
const arrive = () => {
  for (const f of coming.values()) f()
  coming.clear()
}
const maps = (m: THREE.MeshStandardMaterial) => [m.map, m.normalMap, m.roughnessMap, m.aoMap]
const files = (m: THREE.MeshStandardMaterial) => maps(m).map((t) => t?.name)

it('the shape first, the maps after it: the copy has them too, in slots that were filled before', () => {
  const finish = sourcedFinishMaterial('buff', 'high')!, copy = copyOfFinish(finish), version = copy.version, key = copy.customProgramCacheKey()
  assert.notEqual(copy, finish)
  assert.ok(maps(copy).every(Boolean), 'no slot is empty meanwhile: a map more would be another program')
  assert.ok(files(copy).every((f) => !f))
  arrive()
  assert.deepEqual(files(finish).map((f) => f?.split('/').pop()), ['color.512.webp', 'normal.512.webp', 'orm.512.webp', 'orm.512.webp'])
  assert.deepEqual(maps(copy), maps(finish))
  assert.equal(copy.version, version, 'the program is not built again')
  assert.equal(copy.customProgramCacheKey(), key)
})
it('the maps first, the shape after them', () => {
  const finish = sourcedFinishMaterial('terracotta', 'high')!
  arrive()
  assert.deepEqual(maps(copyOfFinish(finish)), maps(finish))
  assert.ok(files(finish).every(Boolean))
})
it('on Low there are only colour and grain, and no slot is added', () => {
  const finish = sourcedFinishMaterial('red-slip', 'low')!, copy = copyOfFinish(finish)
  arrive()
  assert.deepEqual(maps(copy), maps(finish))
  assert.equal(copy.roughnessMap, null)
})
it('a copy that is gone gets nothing any more, and another material is simply copied', () => {
  const finish = sourcedFinishMaterial('stone', 'high')!, copy = copyOfFinish(finish), before = maps(copy)
  copy.dispose()
  arrive()
  assert.deepEqual(maps(copy), before)
  assert.equal(copyOfFinish(new THREE.MeshStandardMaterial({ name: 'own' })).name, 'own')
})
it('the labelled works are drawn with such copies', () => {
  assert.match(fs.readFileSync('src/museum/models/GLTFModel.tsx', 'utf8'), /copyOfFinish\(material \?\? p\.material\)/)
})
