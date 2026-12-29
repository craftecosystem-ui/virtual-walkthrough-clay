/** What is seen past the walls (navigation/openView.ts, blockers.ts), against single lines of sight through the walls themselves. */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { clear, EYES, stands } from '../../scripts/sight'
import { zoneAt } from '../../src/museum/config/layout'
import { KEY } from '../../src/museum/config/museum'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { BLOCKERS } from '../../src/museum/navigation/blockers'
import { outlined, viewFrom, type Blocker, type Box } from '../../src/museum/navigation/openView'
import { THINGS, WAYS } from './sightThings'

const box = (minX: number, maxX: number, minZ: number, maxZ: number, top = 2, bottom = 0): Box => ({ minX, maxX, minZ, maxZ, top, bottom })
/** A round wall about the origin, from angle to angle, of n pieces that share their edges. */
const round = (r: number, t: number, from: number, to: number, n: number, top = 4): Blocker[] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n, near = r / Math.cos((b - a) / 2)
    return outlined([near * Math.cos(a), near * Math.sin(a), (r + t) * Math.cos(a), (r + t) * Math.sin(a), (r + t) * Math.cos(b), (r + t) * Math.sin(b), near * Math.cos(b), near * Math.sin(b)], top)
  })

it('hides a box behind one wall, behind two that meet, and shows it past the end or over the top', () => {
  const b = box(-0.5, 0.5, 5, 6)
  assert.equal(viewFrom([], 0, 1.6, 0)(b), true)
  assert.equal(viewFrom([box(-2, 2, 2, 2.2, 4)], 0, 1.6, 0)(b), false)
  assert.equal(viewFrom([box(-2, 0, 2, 2.2, 4), box(0, 2, 2, 2.2, 4)], 0, 1.6, 0)(b), false)
  assert.equal(viewFrom([box(-2, 0, 2, 2.2, 4), box(0.05, 2, 2, 2.2, 4)], 0, 1.6, 0)(b), true)
  assert.equal(viewFrom([box(-2, 2, 2, 2.2, 1.7)], 0, 1.6, 0)({ ...b, top: 3 }), true)
  assert.equal(viewFrom([box(-2, 2, 2, 2.2, 1.7)], 0, 1.6, 0)({ ...b, top: 1.5 }), false)
  assert.equal(viewFrom([box(-2, 2, 8, 8.2, 4)], 0, 1.6, 0)(b), true)
})
it('a wall the eye all but touches hides nothing: the picture is cut open there', () => {
  const b = box(-0.5, 0.5, 5, 6), wall = [box(-2, 2, 0.2, 0.8, 4)]
  assert.equal(viewFrom(wall, 0, 1.6, 0)(b), true)
  assert.equal(viewFrom(wall, 0, 1.6, -0.2)(b), false)
  // squeezed between the west wall of the annex and the clay before it: the trees outside show through the wall
  const tree = box(-20, -18, 20, 22, 4)
  assert.equal(viewFrom(BLOCKERS, -4.53, 1.62, 23.75)(tree), true)
  assert.equal(viewFrom(BLOCKERS, -4.25, 1.62, 23.75)(tree), false)
})
it('answers the same whichever way the eye looks, and whichever way round an outline goes', () => {
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2 + 0.01, c = Math.cos(a), s = Math.sin(a)
    const wall = (x0: number, x1: number) => {
      const p = [x0, 2, x1, 2, x1, 2.2, x0, 2.2], q: number[] = []
      for (let i = 0; i < 8; i += 2) q.push(p[i] * c - p[i + 1] * s, p[i] * s + p[i + 1] * c)
      return outlined(k % 2 ? q : [q[6], q[7], q[4], q[5], q[2], q[3], q[0], q[1]], 4)
    }
    // a box turned with the walls would not be upright: a square round the same place, 6 m off
    const x = -6 * s, z = 6 * c, b = box(x - 0.4, x + 0.4, z - 0.4, z + 0.4)
    assert.equal(viewFrom([wall(-2, 2)], 0, 1.6, 0)(b), false, `turned ${k}`)
    assert.equal(viewFrom([wall(-2, 0.05), wall(0.05, 2)], 0, 1.6, 0)(b), false, `turned ${k}, of two`)
    assert.equal(viewFrom([wall(-2, 0)], 0, 1.6, 0)(b), true, `turned ${k}, past the end`)
  }
})
it('a round wall of straight pieces has no gaps, and opens where it ends', () => {
  const out = box(9, 10, -0.5, 0.5)
  for (const n of [24, 37]) {
    const whole = viewFrom(round(5, 0.3, 0, Math.PI * 2, n), 1.3, 1.6, 0.7)
    for (let a = 0; a < 6.28; a += 0.05) assert.equal(whole(box(9 * Math.cos(a) - 0.4, 9 * Math.cos(a) + 0.4, 9 * Math.sin(a) - 0.4, 9 * Math.sin(a) + 0.4)), false, `${n} pieces, at ${a.toFixed(2)}`)
  }
  assert.equal(viewFrom(round(5, 0.3, 0.2, Math.PI * 2 - 0.2, 24), 0, 1.6, 0)(out), true)
  assert.equal(viewFrom(round(5, 0.3, 0.2, Math.PI * 2 - 0.2, 24), 0, 1.6, 4)(out), false)
})

const things = THINGS.map((t) => {
  const xs = t.points.map((p) => p[0]), ys = t.points.map((p) => p[1]), zs = t.points.map((p) => p[2])
  return { id: t.id, box: box(Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2, Math.max(...ys) + 0.1, Math.min(...ys) - 0.1) }
})
/** A line of sight to some of a box's own points. */
const seen = (x: number, y: number, z: number, b: Box) => {
  for (const u of [0.02, 0.5, 0.98]) for (const v of [0.02, 0.5, 0.98]) for (const w of [0.02, 0.98]) if (clear([x, y, z], [b.minX + (b.maxX - b.minX) * u, b.bottom! + (b.top - b.bottom!) * w, b.minZ + (b.maxZ - b.minZ) * v])) return true
  return false
}
const doorways: [number, number][] = []
for (const w of WAYS) for (let s = -6; s <= 6; s += 0.5) for (const o of [-0.7, 0, 0.7]) doorways.push([w.x + w.nx * s - w.nz * o, w.z + w.nz * s + w.nx * o])
const floor: [number, number][] = []
for (let x = -35.2; x < 36; x += 2.3) for (let z = -35.2; z < 69; z += 2.3) if (zoneAt(x, z)) floor.push([x, z])

it('never leaves out a thing a line of sight reaches: from the whole floor and from every doorway', () => {
  let kept = 0, held = 0
  const wrong: string[] = []
  for (const [i, [x, z]] of [...doorways, ...floor].entries()) if (stands(x, z)) for (const y of i < doorways.length ? EYES : [EYES[i % EYES.length]]) {
    const view = viewFrom(BLOCKERS, x, y, z)
    for (const t of things) {
      if (view(t.box)) kept++
      else if (++held && seen(x, y, z, t.box)) wrong.push(`${t.id} from ${x.toFixed(2)} ${y} ${z.toFixed(2)}`)
    }
  }
  console.log(`of ${kept + held} questions ${held} answered "out of sight"`)
  assert.deepEqual(wrong.filter((_, i) => i % Math.ceil(wrong.length / 20) === 0), [], `${wrong.length} left out`)
  assert.ok(kept + held > 1e6 && held > kept)
})
it('the niches of the gallery ring never hide the work that stands in them', () => {
  const set = SCENE_OBJECTS.filter((o) => { const r = Math.hypot(o.position[0], o.position[2]); return r > KEY.ringR && r < KEY.ringOuterR })
  assert.ok(set.some((o) => o.id === 'craft-bankura-register-17') && set.length > 20, `${set.length} works in niches`)
  let asked = 0
  for (const o of set) {
    const [x, y, z] = o.position, k = (KEY.ringR - 0.05) / Math.hypot(x, z), h = o.height ?? 0.5
    // the work itself, no wider than the niche; from outside the ring the wall does stand before it
    const own = box(x - 0.1, x + 0.1, z - 0.1, z + 0.1, y + h, y)
    for (const [ex, ez] of [...doorways, ...floor]) if (Math.hypot(ex, ez) < KEY.ringR && stands(ex, ez) && clear([ex, 1.62, ez], [x * k, y + h / 2, z * k])) {
      asked++
      assert.ok(viewFrom(BLOCKERS, ex, 1.62, ez)(own), `${o.id} from ${ex.toFixed(2)}, ${ez.toFixed(2)}`)
    }
  }
  assert.ok(asked > 1000, `${asked} lines into niches`)
})
