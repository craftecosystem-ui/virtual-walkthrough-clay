/**
 * WHERE THE SUN IS SEEN FROM — the visitor's own place.
 *
 * Until they agree to more it is the chief city of the time zone their device reports: nothing is
 * asked and nothing is sent. With their leave (`locate`, only ever called by a press) it is the
 * device's own answer, rounded to a tenth of a degree (about 11 km). That is kept on this device
 * under `clay.place.v1` and goes nowhere: tests/unit/clay-place.test.ts names every module that may
 * read it. `forgetPlace` takes it away again.
 */
import { setting } from '../sutradhar/settings'
import type { LatLon } from './solar'
import { OLD_NAMES, ZONES } from './zones.generated'

export interface Place extends LatLon {
  /** The zone's chief city; '' for the device's own answer and for unknown zones. */
  name: string
  /** Given by the device, with leave. */
  exact: boolean
}

const KEY = 'clay.place.v1'

const find = (list: string, start: string) => list.split('|').find((s) => s.startsWith(start))?.slice(start.length)

/** Roughly where the visitor is, from their time zone. */
export function placeOf(zone: string = Intl.DateTimeFormat().resolvedOptions().timeZone, now: Date = new Date()): Place {
  const today = find(OLD_NAMES, `${zone}=`) ?? zone
  const at = find(ZONES, `${today} `)
  if (at) {
    const [lat, lon] = at.split(' ').map(Number)
    return { lat, lon, name: today.split('/').pop()!.replace(/_/g, ' '), exact: false }
  }
  // a zone not listed (UTC, a bare offset): its winter clock tells the longitude, and summer time in
  // January the southern half of the earth
  const jan = new Date(now.getFullYear(), 0, 1).getTimezoneOffset()
  const jul = new Date(now.getFullYear(), 6, 1).getTimezoneOffset()
  const lon = -Math.max(jan, jul) / 4
  return { lat: jan < jul ? -30 : 25, lon: lon > 180 ? lon - 360 : lon, name: '', exact: false }
}

function stored(): Place | null {
  if (typeof window === 'undefined') return null
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { lat?: unknown; lon?: unknown } | null
    if (typeof p?.lat === 'number' && typeof p.lon === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180) return { lat: p.lat, lon: p.lon, name: '', exact: true }
  } catch {
    /* storage blocked */
  }
  return null
}

let place: Place = stored() ?? placeOf()
const subs = new Set<(now: Place, was: Place) => void>()

/** The place the curators chose for everybody, while they want that. */
let chosen: Place = { lat: 0, lon: 0, name: '', exact: false }
export function getPlace(): Place {
  if (setting('sky', 'place') === 'visitor') return place
  const lat = setting('sky', 'lat'), lon = setting('sky', 'lon')
  if (chosen.lat !== lat || chosen.lon !== lon) chosen = { ...chosen, lat, lon }
  return chosen
}
export function onPlace(f: (now: Place, was: Place) => void) {
  subs.add(f)
  return () => void subs.delete(f)
}
export function setPlace(p: Place) {
  const was = place
  place = p
  subs.forEach((f) => f(p, was))
}

export const canLocate = () => typeof window !== 'undefined' && !!navigator.geolocation && window.isSecureContext

const tenth = (v: number) => Math.round(v * 10) / 10 || 0

/** Ask the device where it is (the browser asks the visitor first). False: refused or impossible, and nothing changes. */
export function locate(): Promise<boolean> {
  if (!canLocate()) return Promise.resolve(false)
  return new Promise((done) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const p = { lat: tenth(coords.latitude), lon: tenth(coords.longitude) }
        try {
          localStorage.setItem(KEY, JSON.stringify(p))
        } catch {
          /* storage blocked: it holds for this visit */
        }
        setPlace({ ...p, name: '', exact: true })
        done(true)
      },
      () => done(false),
      { maximumAge: 3600000, timeout: 12000 },
    ),
  )
}

/** Back to the time zone's place; nothing is left on the device. */
export function forgetPlace() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* storage blocked */
  }
  setPlace(placeOf())
}
