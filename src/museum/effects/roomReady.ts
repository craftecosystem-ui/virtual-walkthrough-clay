/**
 * Which rooms have been drawn once on the graphics chip (effects/Precompile.tsx, in portions). One rule for every way of arriving, on foot, by the map, a link, the tour: a room comes into the visitor's picture
 * only when it has been (navigation/zoneCulling.tsx). They are made ready ahead of the visitor; whoever outruns that on foot is held a step before the place from which the room is seen, with the picture whole
 * (navigation/VisitorController.tsx), and whoever is set down there waits behind the veil (ui/Minimap.tsx), with nothing drawn meanwhile, so that the chip does only this.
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

/** Everything is ready: nobody needs to ask any more. */
export const everythingReady = () => rooms.all
/** Whether somebody on foot is held for a room. */
export const isHeld = () => usePrecompileProgress.getState().held

/** Waits until these rooms are ready, behind the veil or `held` on foot; those that are already are left out. */
export function awaitRooms(ids: Iterable<ZoneId>, held = false) {
  const missing = [...ids].filter((z) => !isRoomReady(z)), before = awaited(), now = held && missing.length > 0
  if (missing.length === before.length && missing.every((z) => before.includes(z)) && now === isHeld()) return
  if (now !== isHeld() && typeof performance !== 'undefined') performance.mark(now ? 'held on foot' : 'goes on')
  usePrecompileProgress.setState({ awaited: missing, held: now, ...(before.length && missing.length ? {} : { done: 0, total: 0 }) })
  listen()
}

/** Something came for the rooms somebody waits for, though no portion is done yet. */
export const stillComing = () => {
  if (awaited().length) listen()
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
  awaitRooms(awaited(), isHeld())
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
