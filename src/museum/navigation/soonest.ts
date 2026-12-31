/** How soon somebody could have a room before their eyes: the seconds from a place, at the briskest pace and straight through every wall, to the nearest spot from which the room is drawn (zoneSets.ts). Nobody is ever quicker. */
import { ZONES, type ZoneId } from '../config/layout'
import { MUSEUM } from '../config/museum'
import { seenFrom } from './sight'
import { CELLS, MIN_X, MIN_Z } from './sightTable'
import { listedZones, zoneOn } from './zoneSets'

/** From the middle of a square metre to its corner; the lists of the rooms, which change slowly, are asked at every other metre. */
const HALF = Math.SQRT1_2, WIDE = 3 * HALF

let done: { key: string; seconds: Map<ZoneId, number> } | null = null

export function soonest(from: { x: number; z: number }): (zone: ZoneId) => number {
  const key = `${from.x},${from.z}`
  if (done?.key !== key) {
    const nearest = new Map<ZoneId, number>()
    const near = (zones: Iterable<ZoneId>, d: number) => {
      for (const zone of zones) if (d < (nearest.get(zone) ?? Infinity)) nearest.set(zone, d)
    }
    for (let i = 0; i < CELLS.length; i++)
      for (let k = 0; k * 2 < CELLS[i].length; k++) {
        const x = MIN_X + k + 0.5, z = MIN_Z + i + 0.5, seen = seenFrom(x, z)
        // nobody can stand there
        if (!seen.length) continue
        const d = Math.hypot(x - from.x, z - from.z)
        near(seen, Math.max(0, d - HALF))
        if (i % 2 === 0 && k % 2 === 0) near(listedZones(zoneOn(x, z), x, z), Math.max(0, d - WIDE))
      }
    // a room that shows from no floor (the sky rim) is ridden or jumped to: as soon as the last of the others
    const last = Math.max(0, ...nearest.values())
    done = { key, seconds: new Map(ZONES.map((z) => [z.id, (nearest.get(z.id) ?? last) / MUSEUM.visitor.briskSpeed])) }
  }
  const { seconds } = done
  return (zone) => seconds.get(zone) ?? 0
}
