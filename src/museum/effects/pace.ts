/** How often the picture is drawn while somebody is held on foot (effects/HoldPace.tsx). */

/** Pictures further apart than this (ms) are slow: below it nothing is changed. */
export const SLOW_MS = 100

export const median = (of: readonly number[]) => [...of].sort((a, b) => a - b)[of.length >> 1] ?? 0

/** From one picture to the next while one looks round, and while one only stands. */
export const TURNING_MS = 330
export const STANDING_MS = 1000

/** Milliseconds to wait after a picture on a machine whose pictures are `gap` apart; 0: as ever. */
export const pauseAfter = (gap: number, turning: boolean) => (gap <= SLOW_MS ? 0 : turning ? Math.max(80, TURNING_MS - gap) : Math.max(300, STANDING_MS - gap))
