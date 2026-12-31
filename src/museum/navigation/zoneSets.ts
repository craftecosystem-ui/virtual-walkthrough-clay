/**
 * Which zones are drawn for a visitor at a place: the lists of ZONE_VISIBILITY (layout.ts), and with them whatever the walls
 * leave in sight from there (sight.ts). The lists alone missed rooms seen through two openings, whose works then came up
 * only when one stood nearer; they stay because what they hold beyond that still throws shadows and shows in the pool.
 */
import { ZONES, ZONE_VISIBILITY, zoneAt, zoneDistance, type ZoneId } from '../config/layout'
import { DEG, KEY, MUSEUM } from '../config/museum'
import { seenFrom } from './sight'

const MARGIN = 1.6

/** Zones within MARGIN of the point that can be seen from `from` — catches thresholds. */
function nearbyZones(x: number, z: number, from: ZoneId): ZoneId[] {
  const open = ZONE_VISIBILITY[from] ?? [from]
  return ZONES.filter((zn) => open.includes(zn.id) && zoneDistance(zn, x, z) <= MARGIN).map((zn) => zn.id)
}

/** Outside every zone (inside a wall or a door threshold): the closest zone footprint. */
export function nearestZone(x: number, z: number): ZoneId | null {
  let best: ZoneId | null = null
  let bestD = Infinity
  for (const zn of ZONES) {
    // the roof (level 2) lies over the court: only the perch puts the visitor there
    if (zn.level === 2) continue
    const d = zoneDistance(zn, x, z)
    if (d < bestD) {
      bestD = d
      best = zn.id
    }
  }
  return best
}

/*
 * Deep in the annex the description wall H closes the view north: the rotunda shows only past
 * H's ends, along the sight lines that clear the annex mouth's corners. Each side's zones stay
 * in the set while such a line exists (with a margin), and drop out once the visitor is too far
 * in or too far to that side to see past the end.
 */
const H_WALL = MUSEUM.descriptionWall
const H_OUT = H_WALL.r + H_WALL.thickness / 2 + 0.3
/** H's ends (its entrance face, plus a margin): east (x > 0) and west. */
const H_END = { east: [H_OUT * Math.cos(H_WALL.fromDeg * DEG), H_OUT * Math.sin(H_WALL.fromDeg * DEG)], west: [H_OUT * Math.cos(H_WALL.toDeg * DEG), H_OUT * Math.sin(H_WALL.toDeg * DEG)] } as const
/** The annex mouth's corners, where its side walls meet the drum (a margin wider). */
const MOUTH = { x: KEY.annexHalf + 0.3, z: Math.sqrt(KEY.lobeR * KEY.lobeR - KEY.annexHalf * KEY.annexHalf) }
const PAST_EAST: ZoneId[] = ['ring-a', 'inner', 'duplex']
const PAST_WEST: ZoneId[] = ['ring-c', 'hallway-d', 'inner', 'duplex']

/** Whether a line from (x, z) in the annex clears the mouth's corner on side `s` and passes H's end there. */
function seesPast(x: number, z: number, s: 1 | -1): boolean {
  const [ex, ez] = s > 0 ? H_END.east : H_END.west
  if (z <= MOUTH.z + 0.5) return true
  // sideways run per metre northwards: to the mouth's corner, and to H's end
  const toCorner = (s * MOUTH.x - x) / (z - MOUTH.z)
  const toEnd = (ex - x) / (z - ez)
  return s > 0 ? toCorner > toEnd : toCorner < toEnd
}

/** The annex's own set, narrowed to what the visitor can see from where they stand. */
function annexSet(x: number, z: number): ZoneId[] {
  const all = ZONE_VISIBILITY.annex ?? ['annex']
  const east = seesPast(x, z, 1)
  const west = seesPast(x, z, -1)
  return all.filter((id) => (!PAST_EAST.includes(id) && !PAST_WEST.includes(id)) || (east && PAST_EAST.includes(id)) || (west && PAST_WEST.includes(id)))
}

/** The zones listed for a visitor at (x, z) whose zone is `here`; every zone while that is not known. */
export function listedZones(here: ZoneId | null, x: number, z: number): Set<ZoneId> {
  const set = new Set<ZoneId>()
  for (const id of here ? [here, ...nearbyZones(x, z, here)] : ZONES.map((q) => q.id)) {
    for (const v of id === 'annex' ? annexSet(x, z) : (ZONE_VISIBILITY[id] ?? [id])) set.add(v)
  }
  return set
}

/** The zones drawn for a visitor on the ground: those listed and those in sight. */
export function drawnZones(here: ZoneId | null, x: number, z: number): Set<ZoneId> {
  const set = listedZones(here, x, z)
  for (const id of seenFrom(x, z)) set.add(id)
  return set
}

/** The zone of a place on the ground, the nearest one in a doorway or a wall. */
export const zoneOn = (x: number, z: number): ZoneId | null => zoneAt(x, z)?.id ?? nearestZone(x, z)
/** The zones drawn from a place on the ground. */
export const drawnFrom = (x: number, z: number) => drawnZones(zoneOn(x, z), x, z)
