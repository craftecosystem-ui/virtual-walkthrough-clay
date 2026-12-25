/**
 * Time of day for the HUD (SPECTACLE F9): live sun or a held clock time, and the named moments.
 *
 * The lighting reads the store's `timeMode` / `dayHours` (lighting/atmosphere/dayCurve.ts turns
 * them into the sun). A visit starts as the curator chose (`atmosphere.defaultTime`, normally
 * Live); the visitor's change is remembered for the rest of the browser session only, so the
 * next visit starts with the real sun again.
 */
import { useEffect } from 'react'
import { kindProps } from '../spectacle/settings'
import { useMuseum, type TimeOfDay } from '../state/store'
import { offered } from '../sutradhar/hours'

/** The named moments; their names are the keys `time.*`. */
export const TIME_OPTIONS: { value: TimeOfDay }[] = [{ value: 'morning' }, { value: 'midday' }, { value: 'golden' }, { value: 'dusk' }, { value: 'night' }]

const KEY = 'clay.time.v1'
const isTime = (v: unknown): v is TimeOfDay => TIME_OPTIONS.some((o) => o.value === v)

/** The curator's starting time ('live' or a named moment; the schema's 'noon' is the midday preset). */
export function defaultTime(): 'live' | TimeOfDay {
  const v = kindProps('atmosphere').defaultTime
  if (v === 'noon') return 'midday'
  return v === 'live' || isTime(v) ? v : 'live'
}

/** May the visitor change the time (the curator's `allowScrub`)? */
export const timeScrubAllowed = () => kindProps('atmosphere').allowScrub !== false

/** The named moments the curators offer, in the order of the day. */
export const hoursOffered = () => offered(TIME_OPTIONS)

/** T shortcut: live → morning → midday → golden hour → dusk → night → live. */
export function cycleTimeOfDay() {
  if (!timeScrubAllowed()) return
  const s = useMuseum.getState()
  const hours = hoursOffered()
  if (s.timeMode === 'live') return s.setTimeOfDay(hours[0].value)
  const i = hours.findIndex((o) => o.value === s.timeOfDay)
  if (i === hours.length - 1) s.setTimeMode('live')
  else s.setTimeOfDay(hours[(i + 1) % hours.length].value)
}

function applyStart() {
  const s = useMuseum.getState()
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { mode?: unknown; hours?: unknown } | null
    if (stored?.mode === 'live') return s.setTimeMode('live')
    if (stored?.mode === 'manual' && typeof stored.hours === 'number' && isFinite(stored.hours)) return s.setDayHours(stored.hours)
  } catch {
    /* storage unavailable: start as the curator chose */
  }
  const d = defaultTime()
  if (d === 'live') s.setTimeMode('live')
  else s.setTimeOfDay(d)
}

/** Start the visit at the curator's time (or this session's last choice) and remember changes. */
export function useTimeOfDayPersistence() {
  useEffect(() => {
    applyStart()
    return useMuseum.subscribe((s, prev) => {
      if (s.timeMode === prev.timeMode && s.dayHours === prev.dayHours) return
      try {
        sessionStorage.setItem(KEY, JSON.stringify(s.timeMode === 'live' ? { mode: 'live' } : { mode: 'manual', hours: s.dayHours }))
      } catch {
        /* ignore */
      }
    })
  }, [])
}
