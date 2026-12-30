import assert from 'node:assert/strict'
import { it } from 'node:test'
import { SOURCED_REGISTRY } from '../../src/museum/config/sourcedRegistry.generated'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { isGlass } from '../../src/museum/models/seeThrough'

it('the lantern has glass one sees through and metal one does not', () => {
  assert.equal(isGlass('Lantern_01_brass', 1), false)
  assert.equal(isGlass('Lantern_01_glass', 0), true)
  assert.equal(isGlass('any glass', 1), true)
  assert.equal(isGlass('wood', 0), false)
})

it('of the things lying by the Kumartuli bench none sticks in another', () => {
  // the outline of each on the floor, turned as it lies
  const lying = SCENE_OBJECTS.filter((o) => o.id.startsWith('kumartuli-bench-')).map((o) => {
    const [x0, , z0, x1, , z1] = SOURCED_REGISTRY[String(o.props!.slug)].bbox
    const a = ((o.rotationDeg ?? 0) * Math.PI) / 180
    return { id: o.id, x: o.position[0], z: o.position[2], ux: [Math.cos(a), -Math.sin(a)], uz: [Math.sin(a), Math.cos(a)], hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 }
  })
  assert.equal(lying.length, 6)
  const reach = (b: (typeof lying)[number], [x, z]: number[]) => b.hx * Math.abs(b.ux[0] * x + b.ux[1] * z) + b.hz * Math.abs(b.uz[0] * x + b.uz[1] * z)
  for (const [i, a] of lying.entries())
    for (const b of lying.slice(i + 1)) {
      const apart = [a.ux, a.uz, b.ux, b.uz].some((n) => Math.abs((a.x - b.x) * n[0] + (a.z - b.z) * n[1]) > reach(a, n) + reach(b, n))
      assert.ok(apart, `${a.id} and ${b.id}`)
    }
})
