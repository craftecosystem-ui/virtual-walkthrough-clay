/** What is held off the picture while its programs compile comes back (effects/holdBack.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import * as THREE from 'three'
import { heldBack, holdBack } from '../../src/museum/effects/holdBack'

const eye = new THREE.PerspectiveCamera()
const drawn = (o: THREE.Object3D) => o.layers.test(eye.layers)

it('holds an object off the picture and lets it back in', () => {
  const o = new THREE.Mesh()
  const back = holdBack([o])
  assert.equal(drawn(o), false)
  back()
  assert.equal(drawn(o), true)
  assert.equal(heldBack(o), false)
})
it('gives back the layers an object came from', () => {
  const o = new THREE.Mesh()
  o.layers.enable(3)
  const mask = o.layers.mask
  holdBack([o])()
  assert.equal(o.layers.mask, mask)
})
it('lets an object back in that arrived twice, alone and with its group, whichever is ready first', () => {
  for (const order of [[0, 1], [1, 0]]) {
    const o = new THREE.Mesh()
    const backs = [holdBack([o]), holdBack([o])]
    for (const i of order) backs[i]()
    assert.equal(drawn(o), true, order.join())
  }
})
