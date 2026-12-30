/** How soon somebody could see into a room: the seconds from a place, at the briskest pace and straight through every wall, to the nearest spot from which the room is seen (sight.ts). Nobody is ever quicker. */
import type { ZoneId } from '../config/layout'
import { MUSEUM } from '../config/museum'
import { seenFrom } from './sight'
import { CELLS, MIN_X, MIN_Z, ORDER } from './sightTable'

export function soonest(from: { x: number; z: number }): (zone: ZoneId) => number {
  const nearest = new Map<ZoneId, number>()
  for (let i = 0; i < CELLS.length; i++)
    for (let k = 0; k * 2 < CELLS[i].length; k++) {
      const x = MIN_X + k + 0.5, z = MIN_Z + i + 0.5
      // to the near edge of the square metre
      const d = Math.max(0, Math.hypot(x - from.x, z - from.z) - 0.71)
      for (const zone of seenFrom(x, z)) if (d < (nearest.get(zone) ?? Infinity)) nearest.set(zone, d)
    }
  // a room that is seen from no floor (the sky rim, a cellar) is ridden or jumped to: as soon as the last of the others
  const last = Math.max(0, ...ORDER.map((z) => nearest.get(z) ?? 0))
  return (zone) => (nearest.get(zone) ?? last) / MUSEUM.visitor.briskSpeed
}
