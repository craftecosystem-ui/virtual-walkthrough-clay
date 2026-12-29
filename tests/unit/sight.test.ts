/**
 * Whatever can be seen is drawn (navigation/zoneSets.ts, sight.ts): from both sides of every door and arch, and from all over
 * the floor, nothing with a clear line of sight belongs to a zone that is hidden. The lines run from point to point past the
 * walls' true curves, apart from the fan of rays that made the table.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { clear, look, MIN, stands } from '../../scripts/sight'
import { zoneAt, ZONES, type ZoneId } from '../../src/museum/config/layout'
import { seenFrom } from '../../src/museum/navigation/sight'
import { MIN_X, MIN_Z, ORDER } from '../../src/museum/navigation/sightTable'
import { drawnZones, listedZones, zoneOn } from '../../src/museum/navigation/zoneSets'
import { THINGS, WAYS } from './sightThings'

type Sets = (here: ZoneId | null, x: number, z: number) => Set<ZoneId>
type Place = { name: string; x: number; z: number }

const doorways: Place[] = WAYS.flatMap((w) => {
  const out: Place[] = []
  for (let s = -5; s <= 5.01; s += 0.5) for (const o of [-0.6, 0, 0.6]) out.push({ name: `${w.id} ${s.toFixed(1)} m`, x: w.x + w.nx * s - w.nz * o, z: w.z + w.nz * s + w.nx * o })
  return out
}).filter((p) => stands(p.x, p.z))
const floor: Place[] = []
for (let x = -35.3; x < 36; x += 1.7) for (let z = -35.3; z < 69; z += 1.7) if (zoneAt(x, z) && stands(x, z)) floor.push({ name: `${zoneAt(x, z)!.id} ${x.toFixed(1)}, ${z.toFixed(1)}`, x, z })

/** What stands in clear sight of a place and is not drawn there. */
function missing(sets: Sets, p: Place): string[] {
  const set = sets(zoneOn(p.x, p.z), p.x, p.z)
  return THINGS.filter((t) => !t.zones.some((z) => set.has(z)) && t.points.some((q) => clear([p.x, 1.62, p.z], q))).map((t) => `${p.name}: ${t.id} (${t.zones.join(', ')})`)
}

describe('whatever can be seen is drawn', () => {
  it('looks for real things from real places', () => {
    assert.ok(THINGS.length > 400, `${THINGS.length} things`)
    for (const t of THINGS) assert.ok(t.points.length && t.points.flat().every(Number.isFinite), t.id)
    assert.ok(doorways.length > 400 && floor.length > 1000, `${doorways.length} and ${floor.length} places`)
    // a thing no line reaches from the middle of its own room would prove nothing
    const reached = THINGS.filter((t) => t.points.some((q) => floor.some((p) => zoneAt(p.x, p.z)!.id === t.zones[0] && clear([p.x, 1.62, p.z], q))))
    assert.ok(reached.length > THINGS.length * 0.9, `${reached.length} of ${THINGS.length} things are in sight of their own room`)
  })
  it('on both sides of every door and arch', () => {
    assert.deepEqual(doorways.flatMap((p) => missing(drawnZones, p)), [])
  })
  it('all over the floor', () => {
    assert.deepEqual(floor.flatMap((p) => missing(drawnZones, p)), [])
  })
  it('would find the fault of the lists alone', () => {
    assert.ok(doorways.some((p) => missing(listedZones, p).length > 0))
    assert.ok(floor.some((p) => missing(listedZones, p).length > 0))
  })
  it('draws all that the lists hold', () => {
    for (const p of [...doorways, ...floor]) {
      const here = zoneOn(p.x, p.z)
      const set = drawnZones(here, p.x, p.z)
      for (const z of listedZones(here, p.x, p.z)) assert.ok(set.has(z), `${p.name}: ${z}`)
    }
  })
  it('the table is that of the walls as they are', () => {
    assert.deepEqual([MIN_X, MIN_Z, ...ORDER], [MIN.x, MIN.z, ...ZONES.map((z) => z.id)])
    for (const p of floor) assert.ok(seenFrom(p.x, p.z).includes(zoneAt(p.x, p.z)!.id), `${p.name} sees its own room`)
    for (const p of [...doorways, ...floor].filter((_, i) => i % 60 === 7)) {
      const bits = look(p.x, p.z, 240)
      const told = seenFrom(p.x, p.z)
      for (const [i, z] of ZONES.entries()) if (bits & (1 << i)) assert.ok(told.includes(z.id), `${p.name} sees ${z.id}: run npx tsx scripts/sight.ts`)
    }
  })
})
