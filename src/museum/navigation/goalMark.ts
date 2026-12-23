/** The mark a click on the floor leaves: where one is going, and since when. Drawn by navigation/FloorMark.tsx. */
import { visitor, type WalkTarget } from '../state/visitor'

/** Seconds the ripples run. */
export const RIPPLE_S = 1.1
/** The ring under the pointer: its radii (m), its colour and how opaque it gets. */
export const RING = { inner: 0.2, outer: 0.235, color: '#fffaf0', opacity: 0.55 } as const

export const floorMark = { x: 0, y: 0, z: 0, since: Infinity, target: null as WalkTarget | null }

export function markGoal(target: WalkTarget, y: number) {
  Object.assign(floorMark, { x: target.x, y, z: target.z, since: 0, target })
}

/** Still on the way to the mark (the walk may end anywhere: arrived, a key, the thumb stick, another click). */
export const goingToMark = () => floorMark.target !== null && visitor.walkTarget === floorMark.target

/** Two ripples run out from the ring, the second a little later: [radius in m, opacity] at `t` seconds after the click. */
export function ripple(t: number, second: boolean): [number, number] {
  const run = Math.min(1, Math.max(0, t / RIPPLE_S))
  const k = second ? Math.max(0, run * 1.35 - 0.35) : run
  if (run >= 1 || (second && k === 0)) return [RING.outer, 0]
  const eased = 1 - (1 - k) * (1 - k)
  return [RING.outer + ((second ? 0.72 : 1.05) - RING.outer) * eased, (second ? 0.6 : 0.85) * (1 - k) * (1 - k)]
}
