/**
 * Which rooms have had their first draw on the graphics chip (effects/Precompile.tsx). Whoever is taken to a room that has not (by the map, a link, the tour) waits behind the veil until it has:
 * without that the first picture of the court held a Mac for 12 to 20 seconds, with the page standing still. Nothing is drawn meanwhile, so that the chip does only this.
 */
import type { ZoneId } from '../config/layout'
import { usePrecompileProgress } from './precompileProgress'

const rooms = { ready: new Set<ZoneId>(), all: false }

/** A new scene (another level, after a loss): nothing is ready any more. */
export const nothingReady = () => {
  rooms.ready.clear()
  rooms.all = false
}
export const roomsReady = (ids: Iterable<ZoneId>) => {
  for (const id of ids) rooms.ready.add(id)
}
/** Nobody waits any longer: all is done, or nothing more will come. */
export const allReady = () => {
  rooms.all = true
}
export const isRoomReady = (id: ZoneId | undefined) => !id || rooms.all || rooms.ready.has(id)

/** The room a visitor waits for behind the veil, or null. */
export const wantedRoom = () => usePrecompileProgress.getState().covered
/** Behind the veil, on the way to this room: it is made ready before all others. */
export const wantRoom = (covered: ZoneId | null) => {
  if (wantedRoom() !== covered) usePrecompileProgress.setState({ covered, done: 0, total: 0 })
}
