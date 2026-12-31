/**
 * The first view's preparation, for the loading bar and the note shown if the visitor enters before it ends:
 * the drawables first-drawn of those it needs, and whether this is the visit's first preparation (a tier
 * change prepares again: "Applying graphics settings"). `roomHere`: the first room's own files have all arrived.
 * `awaited`: the rooms somebody waits for (effects/roomReady.ts); `done` and `total` then count for them. `held`: not behind the veil but on foot, a step before the place from which they are seen.
 * `parts`, `mounted`: how many parts of the scene are up, and whether all are (utils/inTurn.tsx).
 */
import { create } from 'zustand'
import type { ZoneId } from '../config/layout'

export const usePrecompileProgress = create<{ done: number; total: number; first: boolean; roomHere: boolean; parts: number; mounted: boolean; awaited: readonly ZoneId[]; held: boolean }>(() => ({ done: 0, total: 0, first: true, roomHere: false, parts: 0, mounted: false, awaited: [], held: false }))
