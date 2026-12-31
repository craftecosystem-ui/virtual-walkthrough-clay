/**
 * Which rooms have been drawn once on the graphics chip (effects/Precompile.tsx, in portions). One rule for every way of arriving, on foot, by the map, a link, the tour: a room comes into the visitor's picture
 * only when it has been (navigation/zoneCulling.tsx). Whoever would see it earlier waits behind the veil (ui/Minimap.tsx); nothing is drawn meanwhile, so that the chip does only this.
 * Without that the first picture with the court in it was one piece of work of 8 to 20 seconds on a Mac without a card of its own, and Chrome then took the graphics from the page.
 */
import type { ZoneId } from '../config/layout'
import { usePrecompileProgress } from './precompileProgress'

/** With no portion done for so long nothing more will come: nobody is kept behind the veil by a fault. */
const SILENCE_MS = 45000
const rooms = { drawn: new Set<ZoneId>(), all: false }
let silence: ReturnType<typeof setTimeout> | undefined

const awaited = () => usePrecompileProgress.getState().awaited
/** The rooms somebody waits for behind the veil. */
export const awaitedRooms = (): readonly ZoneId[] => awaited()
export const isRoomReady = (id: ZoneId) => rooms.all || rooms.drawn.has(id)

function listen() {
  clearTimeout(silence)
  if (awaited().length) silence = setTimeout(allReady, SILENCE_MS)
}

/** Behind the veil until these rooms are ready; those that are already are left out. */
export function awaitRooms(ids: Iterable<ZoneId>) {
  const missing = [...ids].filter((z) => !isRoomReady(z)), before = awaited()
  if (missing.length === before.length && missing.every((z) => before.includes(z))) return
  usePrecompileProgress.setState(before.length && missing.length ? { awaited: missing } : { awaited: missing, done: 0, total: 0 })
  listen()
}

/** Another portion is done: how many of how many. */
export function portionDone(done: number, total: number) {
  if (!awaited().length) return
  usePrecompileProgress.setState({ done, total })
  listen()
}

export function roomsReady(ids: Iterable<ZoneId>) {
  for (const id of ids) {
    rooms.drawn.add(id)
    // for the look scripts, and for whoever looks at the page with the browser's own tools
    if (typeof performance !== 'undefined') performance.mark(`room ready: ${id}`)
  }
  awaitRooms(awaited())
}

/** Nobody waits any longer: all is done, or nothing more will come. */
export function allReady() {
  rooms.all = true
  awaitRooms([])
}

/** A new scene (another level, after a loss): nothing is ready any more, and its own screen covers it. */
export function nothingReady() {
  rooms.drawn.clear()
  rooms.all = false
  awaitRooms([])
}
