/**
 * When the browser takes the graphics away (a driver that restarts, memory that runs out), the old picture cannot go on,
 * also where the graphics come back: what lay on the graphics card is gone and the canvas stays white. So the museum
 * builds its picture anew once, one level of quality lower, where the visitor stands. If that is lost as well it says that
 * this browser cannot show it (App.tsx). The lower level holds for this visit only: the visitor's own choice stays.
 * A browser may also refuse the graphics for a while, as after its graphics process has fallen over in an earlier visit: then the
 * page asks again by itself, and only after a quarter of a minute says that it cannot be shown; behind that notice it goes on asking.
 * Whoever then loads the page again stands where they stood: the place is kept for this browser tab until they are inside.
 */
import { QUALITY_ORDER, type QualityTier } from '../config/quality'

/** The level to build the picture at after a loss; null when it was built anew before. */
export function levelAfterLoss(tier: QualityTier, rebuilt: boolean): QualityTier | null {
  return rebuilt ? null : QUALITY_ORDER[Math.max(0, QUALITY_ORDER.indexOf(tier) - 1)]
}

/** Milliseconds before each new question while the loading screen stands, and then behind the notice (three minutes: Chrome keeps a page out for two). */
export const SOON = [1000, 2000, 4000, 8000]
export const LATER = Array<number>(18).fill(10000)

/** Asks again after each pause; true as soon as the browser gives graphics, false when all was in vain or nobody wants to know any more. */
export async function graphicsBack(has: () => boolean, wanted: () => boolean, pauses: readonly number[], wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))): Promise<boolean> {
  for (const ms of pauses) {
    await wait(ms)
    if (!wanted()) return false
    if (has()) return true
  }
  return false
}

/** Where a visitor stood when the graphics were lost (angles in radians), and the level to go on at. */
export interface Place {
  x: number
  z: number
  yaw: number
  pitch: number
  tier: QualityTier
}
const PLACE = 'museum.place'
/** An older place is no longer the same visit. */
const PLACE_MS = 30 * 60000

/** This page took a kept place: a link to a work that brought the visitor in at first does not lead them away again. */
export const cameBack = { yes: false }

export function keepPlace(p: Place, now = Date.now()) {
  try {
    sessionStorage.setItem(PLACE, JSON.stringify({ ...p, at: now }))
  } catch {
    /* then they begin at the entrance */
  }
}

export function placeKept(now = Date.now()): Place | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PLACE) ?? 'null') as (Place & { at: number }) | null
    const good = !!p && [p.x, p.z, p.yaw, p.pitch].every(Number.isFinite) && QUALITY_ORDER.includes(p.tier) && now - p.at < PLACE_MS
    return good ? { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, tier: p.tier } : null
  } catch {
    return null
  }
}

export function forgetPlace() {
  try {
    sessionStorage.removeItem(PLACE)
  } catch {
    /* nothing was kept */
  }
}
