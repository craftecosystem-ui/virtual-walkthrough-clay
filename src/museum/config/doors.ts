/** The doorways that can be closed (exhibits/ClosedRooms.tsx): only rooms that no other room is reached through. */
import { polar } from './museum'
import { SAT_WALL, SATELLITES } from './satellites'

/** The middle of a doorway, the direction along its wall, and half its width; `rooms`: any of these being closed shuts it. */
export interface Door { rooms: readonly string[]; x: number; z: number; ux: number; uz: number; half: number }

export const DOORS: readonly Door[] = SATELLITES.map((s) => {
  const [x, z] = polar(SAT_WALL.innerC, s.doorDeg)
  const l = Math.hypot(x, z)
  return { rooms: [s.id], x, z, ux: -z / l, uz: x / l, half: SAT_WALL.door.width / 2 }
})
export const CLOSABLE: readonly string[] = [...new Set(DOORS.flatMap((d) => d.rooms))]
