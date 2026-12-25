/** The day of the year the sun is drawn for, when the curators chose a season instead of today. */
import { setting } from './settings'

/** Month and day (UTC) on which each season stands highest or turns. */
const DAYS = { winter: [11, 21], spring: [2, 21], summer: [5, 21], autumn: [8, 23] } as const

export function seasonDay(today: Date): Date {
  const s = setting('light', 'season')
  return s === 'today' ? today : new Date(Date.UTC(today.getUTCFullYear(), ...DAYS[s]))
}
