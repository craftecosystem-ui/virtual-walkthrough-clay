/** The day of the year the sun is drawn for, when the curators chose a season instead of today. */
import { setting } from './settings'

/** Month and day (UTC) on which each season stands highest or turns, north of the equator. */
const DAYS = { winter: [11, 21], spring: [2, 21], summer: [5, 21], autumn: [8, 23] } as const
const SOUTH = { winter: 'summer', spring: 'autumn', summer: 'winter', autumn: 'spring' } as const

/** `lat`: where the visitor's sun is seen from. South of the equator midsummer is in December. */
export function seasonDay(today: Date, lat: number): Date {
  const s = setting('light', 'season')
  return s === 'today' ? today : new Date(Date.UTC(today.getUTCFullYear(), ...DAYS[lat < 0 ? SOUTH[s] : s]))
}
