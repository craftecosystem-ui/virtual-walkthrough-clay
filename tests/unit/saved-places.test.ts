/** Gallery C as visitors get it: the shelves come from the code, the panel's place from what was saved long ago. The first shelf must not stand before the panel, and a place a curator chose stays. */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { giveWay } from '../../src/museum/content/giveWay'
import { INFOGRAPHICS } from '../../src/museum/config/infographics'
import { GRAND_CRAFTS_OBJECTS } from '../../src/museum/config/grandObjects/crafts'
import { MUSEUM } from '../../src/museum/config/museum'

const own = { infographics: structuredClone(INFOGRAPHICS) }
const panel = own.infographics.find((i) => i.id === 'tradition-c')!
const saved = (at: number) => ({ infographics: [{ ...structuredClone(panel), placement: { surface: 'c-outer-1', at, centerHeight: 1.75 } }] })

it('the place nobody chose gives way to the code\'s own', () => {
  assert.deepEqual(giveWay(saved(2.5222086561928454), own).infographics[0].placement, panel.placement)
})
it('a place a curator chose stays', () => {
  for (const at of [2.4, 2.5222]) assert.equal(giveWay(saved(at), own).infographics[0].placement.at, at)
})
it('nothing saved, or no place with it: nothing is made up', () => {
  assert.deepEqual(giveWay({ infographics: [] }, own).infographics, [])
  const bare = { id: 'tradition-c', title: 'Longpi' }
  assert.deepEqual(giveWay({ infographics: [bare] }, own).infographics[0], bare)
  const other = { id: 'tradition-b', placement: { surface: 'c-outer-1', at: 2.5222086561928454 } }
  assert.deepEqual(giveWay({ infographics: [other] }, own).infographics[0], other)
})
it('the first shelf hangs clear of the panel', () => {
  const [a, b] = MUSEUM.podium.anglesDeg.c, shelf = GRAND_CRAFTS_OBJECTS.find((o) => o.id === 'c-wall-bracket-1')!
  const [x, , z] = shelf.position, r = Math.hypot(x, z)
  // metres along the wall from the middle between the two podiums, where the panel's old place was
  const from = (deg: number) => ((deg - (a + b) / 2) * Math.PI * r) / 180
  const at = from(a * 0.83 + b * 0.17), hung = 2.3017407755141894 - 2.5222086561928454
  assert.ok(Math.abs((panel.placement as { at: number }).at - 2.3017) < 0.001)
  assert.ok(at - hung > panel.width / 2 + 0.25, `${(at - hung).toFixed(2)} m from middle to middle`)
})
