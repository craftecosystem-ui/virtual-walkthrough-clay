/**
 * What can be seen from where. The table (sightTable.ts) holds, for every square metre of the floor, the zones into which a
 * visitor there, or up to a metre further on, can look: through doors, arches and pierced screens, over low walls and past
 * the ends of free-standing ones. It is worked out from the walls themselves by scripts/sight.ts, so that no opening shows
 * a room whose works are not drawn yet. tests/unit/sight.test.ts compares it with the walls; after a change of the walls or
 * the zones: npx tsx scripts/sight.ts
 */
import type { ZoneId } from '../config/layout'
import { CELLS, MIN_X, MIN_Z, ORDER, SETS } from './sightTable'

const NONE: readonly ZoneId[] = []
const lists: (readonly ZoneId[] | undefined)[] = []

/** The zones seen from about here; none where nobody can stand. */
export function seenFrom(x: number, z: number): readonly ZoneId[] {
  const row = CELLS[Math.floor(z - MIN_Z)]
  const at = Math.floor(x - MIN_X)
  const n = row && at >= 0 ? parseInt(row.slice(at * 2, at * 2 + 2), 36) : NaN
  if (!n) return NONE
  return (lists[n] ??= ORDER.filter((_, i) => SETS[n - 1] & (1 << i)))
}
