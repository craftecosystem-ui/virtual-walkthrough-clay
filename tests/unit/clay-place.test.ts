/**
 * The visitor's own place: the sun, the clock and the court's hour lines wherever they are, and
 * their location, which stays on their device.
 *
 * npm test
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, posix, sep } from 'node:path'
import { describe, it } from 'node:test'
import nextConfig from '../../next.config'
import { MUSEUM } from '../../src/museum/config/museum'
import { sundialLines, sunPatch } from '../../src/museum/config/spectacleObjects/court'
import { bucketOf, dayCurve, noonElevation, presetHours, solarNoonHours, sunAt, sunriseSunset } from '../../src/museum/lighting/atmosphere/dayCurve'
import { forgetPlace, getPlace, locate, placeOf } from '../../src/museum/lighting/place'
import { clockDay, clockHours, clockTime, sunDirection, sunPosition, type LatLon } from '../../src/museum/lighting/solar'

const PLACES = {
  Kharagpur: { zone: 'Asia/Kolkata', lat: 22.32, lon: 87.31 },
  Chennai: { zone: 'Asia/Kolkata', lat: 13.08, lon: 80.27 },
  London: { zone: 'Europe/London', lat: 51.5, lon: -0.13 },
  Sydney: { zone: 'Australia/Sydney', lat: -33.87, lon: 151.21 },
  Tromsø: { zone: 'Europe/Oslo', lat: 69.65, lon: 18.96 },
  Kathmandu: { zone: 'Asia/Kathmandu', lat: 27.72, lon: 85.32 },
  Adelaide: { zone: 'Australia/Adelaide', lat: -34.93, lon: 138.6 },
  Chatham: { zone: 'Pacific/Chatham', lat: -43.95, lon: -176.55 },
  Kiritimati: { zone: 'Pacific/Kiritimati', lat: 1.87, lon: -157.43 },
  Fairbanks: { zone: 'America/Anchorage', lat: 64.84, lon: -147.72 },
  Kashgar: { zone: 'Asia/Shanghai', lat: 39.47, lon: 75.99 },
} as const
type Name = keyof typeof PLACES
const FIVE: Name[] = ['Kharagpur', 'Chennai', 'London', 'Sydney', 'Tromsø']

const day = (s: string) => new Date(`${s}T00:00:00Z`)
/** Run with the device's clock in a zone. */
function inZone<T>(zone: string, f: () => T): T {
  const was = process.env.TZ
  process.env.TZ = zone
  try {
    return f()
  } finally {
    if (was === undefined) delete process.env.TZ
    else process.env.TZ = was
  }
}
const at = <T>(name: Name, f: (p: LatLon) => T): T => inZone(PLACES[name].zone, () => f({ lat: PLACES[name].lat, lon: PLACES[name].lon }))
const near = (a: number | null, b: number, tol: number, what: string) => assert.ok(a !== null && Math.abs(a - b) <= tol, `${what}: ${a} is not ${b}`)

describe('sunrise and sunset', () => {
  // U.S. Naval Observatory, aa.usno.navy.mil/api/rstt/oneday, asked on 24 Dec 2026 with tz=0 for the
  // coordinates above, to the minute. Place, date there, sunrise, noon and sunset in universal time,
  // and the hours that the clock there is ahead of it on that date.
  const USNO: [Name, string, string, string, string, number][] = [
    ['Kharagpur', '2026-12-21', '2026-12-21T00:46', '2026-12-21T06:09', '2026-12-21T11:32', 5.5],
    ['Chennai', '2026-03-20', '2026-03-20T00:43', '2026-03-20T06:46', '2026-03-20T12:50', 5.5],
    ['Chennai', '2026-12-21', '2026-12-21T00:56', '2026-12-21T06:37', '2026-12-21T12:18', 5.5],
    ['London', '2026-06-21', '2026-06-21T03:43', '2026-06-21T12:02', '2026-06-21T20:21', 1],
    ['London', '2026-12-21', '2026-12-21T08:04', '2026-12-21T11:59', '2026-12-21T15:53', 0],
    ['Sydney', '2026-06-21', '2026-06-20T21:00', '2026-06-21T01:57', '2026-06-21T06:54', 10],
    ['Sydney', '2026-12-21', '2026-12-20T18:41', '2026-12-21T01:53', '2026-12-21T09:05', 11],
    ['Tromsø', '2026-03-20', '2026-03-20T04:44', '2026-03-20T10:52', '2026-03-20T17:01', 1],
    ['Kathmandu', '2026-10-31', '2026-10-31T00:29', '2026-10-31T06:02', '2026-10-31T11:36', 5.75],
    ['Adelaide', '2026-01-15', '2026-01-14T19:47', '2026-01-15T02:55', '2026-01-15T10:02', 10.5],
    ['Chatham', '2026-12-21', '2026-12-20T15:59', '2026-12-20T23:44', '2026-12-21T07:29', 13.75],
    ['Kiritimati', '2026-03-20', '2026-03-19T16:34', '2026-03-19T22:37', '2026-03-20T04:41', 14],
    // the sun sets after midnight
    ['Fairbanks', '2026-06-21', '2026-06-21T10:58', '2026-06-21T21:53', '2026-06-22T08:48', -8],
    // the clock is two hours ahead of the sun
    ['Kashgar', '2026-06-21', '2026-06-20T23:29', '2026-06-21T06:58', '2026-06-21T14:27', 8],
  ]
  it('are the almanac’s to a minute and a half, on the clock of each place', () => {
    for (const [name, date, rise, noon, set, ahead] of USNO)
      at(name, (p) => {
        const hours = (utc: string) => (Date.parse(`${utc}Z`) - day(date).getTime()) / 3600000 + ahead
        const got = sunriseSunset(day(date), p)
        near(got.rise, hours(rise), 0.025, `${name} ${date} sunrise`)
        near(solarNoonHours(day(date), p), hours(noon), 0.025, `${name} ${date} noon`)
        near(got.set, hours(set), 0.025, `${name} ${date} sunset`)
      })
  })

  it('are missing under the midnight sun and in the polar night', () => {
    // the same source: "continuously above / below the horizon"
    at('Tromsø', (p) => {
      assert.deepEqual(sunriseSunset(day('2026-06-21'), p), { rise: null, set: null })
      assert.deepEqual(sunriseSunset(day('2026-12-21'), p), { rise: null, set: null })
      assert.ok(noonElevation(day('2026-06-21'), p) > 40)
      assert.ok(noonElevation(day('2026-12-21'), p) < 0)
    })
  })
})

describe('the visitor’s clock', () => {
  it('reads back every quarter of an hour in whole, half and quarter-hour zones', () => {
    for (const { zone } of Object.values(PLACES))
      inZone(zone, () => {
        for (const d of ['2026-01-15', '2026-07-15'])
          for (let q = 0; q < 96; q++) {
            const t = clockTime(day(d), q / 4)
            near(clockHours(t), q / 4, 1e-9, `${zone} ${d}`)
            assert.equal(clockDay(t).getTime(), day(d).getTime())
          }
      })
  })

  it('knows the hour that comes twice when summer time ends, and the one that is left out', () => {
    inZone('Europe/London', () => {
      const first = Date.parse('2026-10-25T00:30:00Z')
      const second = Date.parse('2026-10-25T01:30:00Z')
      assert.equal(clockTime(day('2026-10-25'), 1.5, first).getTime(), first)
      assert.equal(clockTime(day('2026-10-25'), 1.5, second).getTime(), second)
      assert.equal(clockTime(day('2026-10-25'), 12, 0).toISOString(), '2026-10-25T12:00:00.000Z')
      assert.equal(clockTime(day('2026-03-29'), 1.5).toISOString(), '2026-03-29T01:30:00.000Z')
    })
    // Lord Howe Island turns its clock by half an hour
    inZone('Australia/Lord_Howe', () => {
      const second = Date.parse('2026-04-04T15:15:00Z')
      assert.equal(clockTime(day('2026-04-05'), 1.75, second).getTime(), second)
    })
  })

  it('turns its date at the visitor’s midnight, on both sides of the date line', () => {
    const t = new Date('2026-10-31T10:30:00Z')
    assert.equal(inZone('Pacific/Kiritimati', () => clockDay(t).toISOString().slice(0, 10)), '2026-11-01')
    assert.equal(inZone('Pacific/Honolulu', () => clockDay(t).toISOString().slice(0, 10)), '2026-10-31')
    assert.equal(inZone('Pacific/Pago_Pago', () => clockDay(t).toISOString().slice(0, 10)), '2026-10-30')
  })
})

describe('the named moments', () => {
  it('are themselves wherever the sun rises, all through the year', () => {
    for (const name of Object.keys(PLACES) as Name[])
      at(name, (p) => {
        for (let i = 0; i < 365; i += 5) {
          const d = new Date(Date.UTC(2026, 0, 1 + i))
          const { rise, set } = sunriseSunset(d, p)
          if (rise === null || set === null || noonElevation(d, p) < 1) continue
          for (const m of ['morning', 'midday', 'golden'] as const) assert.equal(bucketOf(d, presetHours(d, m, p), p), m, `${name} ${d.toISOString().slice(0, 10)} ${m}`)
          const night = sunAt(d, presetHours(d, 'night', p), p).elevationDeg
          const dusk = sunAt(d, presetHours(d, 'dusk', p), p).elevationDeg
          assert.ok(night <= dusk + 0.2, `${name} ${d.toISOString().slice(0, 10)}: night ${night} above dusk ${dusk}`)
        }
      })
  })

  it('stay within the day and never fail at the poles', () => {
    for (const lat of [90, 89.9, -90, 69.7])
      inZone('Europe/Oslo', () => {
        for (let i = 0; i < 365; i += 7)
          for (const m of ['morning', 'midday', 'golden', 'dusk', 'night'] as const) {
            const d = new Date(Date.UTC(2026, 0, 1 + i))
            const h = presetHours(d, m, { lat, lon: 19 })
            assert.ok(h >= 0 && h < 24, `${lat} ${m} ${h}`)
            const s = sunAt(d, h, { lat, lon: 19 })
            assert.ok(Number.isFinite(s.elevationDeg) && s.azimuthDeg >= 0 && s.azimuthDeg <= 360)
          }
      })
  })

  it('light the museum without a leap at each of the five places', () => {
    for (const name of FIVE)
      at(name, (p) => {
        for (const d of ['2026-06-21', '2026-12-21']) {
          const light = (h: number) => {
            const s = sunAt(day(d), h, p)
            const c = dayCurve(s.elevationDeg, s.azimuthDeg)
            return { c, dir: sunDirection({ elevationDeg: c.lightElevationDeg, azimuthDeg: c.lightAzimuthDeg }) }
          }
          let was = light(0)
          for (let i = 1; i <= 1440; i++) {
            const now = light(i / 60)
            assert.ok(Math.abs(now.c.intensity - was.c.intensity) < 0.12, `${name} ${d} intensity at minute ${i}`)
            for (const k of ['night', 'twilight', 'exposure', 'daylight', 'shaft', 'sunset'] as const) assert.ok(Math.abs(now.c[k] - was.c[k]) < 0.06, `${name} ${d} ${k} at minute ${i}`)
            if (Math.hypot(...now.dir.map((v, j) => v - was.dir[j])) > 0.05) assert.ok(now.c.intensity < 0.06 && was.c.intensity < 0.06, `${name} ${d}: the light turns at minute ${i}`)
            was = now
          }
        }
      })
  })
})

describe('the hour lines in the court’s floor', () => {
  const YEAR = Array.from({ length: 73 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + 5 * i)))
  const FLOOR = MUSEUM.podium.ringR
  /** Centre of the light on the floor as the shader masks it (atmosphere/inject.ts): what clears both rims. */
  function lit(t: Date, p: LatLon): [number, number] | null {
    const s = sunPosition(t, p.lat, p.lon)
    if (s.elevationDeg <= 0) return null
    const c = dayCurve(s.elevationDeg, s.azimuthDeg)
    const [lx, ly, lz] = sunDirection({ elevationDeg: c.lightElevationDeg, azimuthDeg: c.lightAzimuthDeg })
    const terraces = MUSEUM.dome.terraces
    const rims = [terraces[terraces.length - 1].y, MUSEUM.dome.collarTop]
    let n = 0
    let sx = 0
    let sz = 0
    for (let x = -22; x <= 22; x += 0.25)
      for (let z = -22; z <= 22; z += 0.25)
        if (rims.every((y) => Math.hypot(x + (lx * y) / ly, z + (lz * y) / ly) < MUSEUM.oculus.r)) {
          n++
          sx += x
          sz += z
        }
    return n ? [sx / n, sz / n] : null
  }
  const off = (q: [number, number], run: [number, number][]) => {
    let best = Infinity
    for (let i = 1; i < run.length; i++) {
      const [[ax, az], [bx, bz]] = [run[i - 1], run[i]]
      const l = (bx - ax) ** 2 + (bz - az) ** 2
      const u = l ? Math.min(1, Math.max(0, ((q[0] - ax) * (bx - ax) + (q[1] - az) * (bz - az)) / l)) : 0
      best = Math.min(best, Math.hypot(q[0] - ax - u * (bx - ax), q[1] - az - u * (bz - az)))
    }
    return best
  }

  it('are crossed by the patch at their hour, on every day of the year', () => {
    for (const name of FIVE)
      at(name, (p) => {
        let met = 0
        for (const d of YEAR) {
          const dial = sundialLines(d, p)
          const eq = sunPosition(clockTime(d, 12), p.lat, p.lon).eqTimeMin
          for (const { h, runs } of dial.hours) {
            const patch = sunPatch(new Date(clockTime(d, h).getTime() - eq * 60000), p)
            if (!patch || Math.hypot(...patch) > FLOOR) continue
            met++
            const miss = Math.min(...runs.map((r) => off(patch, r)))
            assert.ok(miss < 0.03, `${name} ${d.toISOString().slice(0, 10)} ${h}:00: ${miss.toFixed(3)} m beside the line`)
          }
        }
        // the sun over Tromsø never climbs above 44°, and its patch stays on the ring wall
        if (name === 'Tromsø') assert.equal(met, 0)
        else assert.ok(met > 50, `${name}: ${met}`)
      })
  })

  it('carry today’s marks where the light really falls at each full hour', () => {
    for (const name of FIVE)
      at(name, (p) => {
        let seen = 0
        for (const d of [day('2026-03-20'), day('2026-06-21'), day('2026-10-25'), day('2026-12-21')])
          for (let h = 0; h < 24; h++) {
            const light = lit(clockTime(d, h), p)
            if (!light || Math.hypot(...light) > FLOOR) continue
            seen++
            const { marks, today } = sundialLines(d, p)
            const mark = marks.find((m) => m.h === h)
            assert.ok(mark && Math.hypot(mark.at[0] - light[0], mark.at[1] - light[1]) < 0.06, `${name} ${h}:00`)
            assert.ok(Math.min(...today.map((r) => off(light, r))) < 0.06, `${name} ${h}:00 beside today’s path`)
          }
        if (name === 'Tromsø') assert.equal(seen, 0)
        else assert.ok(seen >= 3, `${name}: ${seen}`)
      })
  })

  it('lie towards the pole: north in the north, south in the south', () => {
    at('London', (p) => sundialLines(day('2026-06-21'), p).marks.forEach((m) => assert.ok(m.h < 9 || m.h > 17 || m.at[1] < 0)))
    at('Sydney', (p) => sundialLines(day('2026-06-21'), p).marks.forEach((m) => assert.ok(m.at[1] > 0)))
  })
})

describe('the place', () => {
  it('is guessed from the time zone, by its new and its older names', () => {
    assert.deepEqual(placeOf('Asia/Calcutta'), placeOf('Asia/Kolkata'))
    assert.equal(placeOf('Asia/Calcutta').name, 'Kolkata')
    assert.equal(placeOf('America/Argentina/Buenos_Aires').name, 'Buenos Aires')
    assert.equal(placeOf('Pacific/Chatham').lat, -43.9)
    // every zone this runtime knows has a place, and noon there is near its clock's noon
    for (const zone of Intl.supportedValuesOf('timeZone')) {
      const p = placeOf(zone)
      assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, zone)
      inZone(zone, () => near(solarNoonHours(day('2026-01-15'), p), 12.5, 3.2, zone))
    }
  })

  it('falls back on the clock where the zone is unknown', () => {
    const now = new Date('2026-06-01T00:00:00Z')
    assert.equal(inZone('Asia/Kathmandu', () => placeOf('Unknown/Zone', now)).lon, 86.25)
    assert.equal(inZone('Pacific/Kiritimati', () => placeOf('Unknown/Zone', now)).lon, -150)
    assert.ok(inZone('Australia/Sydney', () => placeOf('Unknown/Zone', now)).lat < 0)
    assert.ok(inZone('Europe/London', () => placeOf('Unknown/Zone', now)).lat > 0)
  })

  it('may be asked for by the pavilion’s own pages', async () => {
    const all = await nextConfig.headers!()
    const policy = all.flatMap((r) => r.headers).filter((h) => h.key === 'Permissions-Policy')
    assert.equal(policy.length, 1)
    assert.match(policy[0].value, /geolocation=\(self\)/)
    assert.match(policy[0].value, /microphone=\(\)/)
  })
})

describe('the visitor’s location', () => {
  const REAL = { latitude: 48.20849, longitude: 16.37208 }
  const LEAKS = /48\.2|16\.3|16\.4|clay\.place/

  /** A browser's window as far as the place, the analytics and the error reports use it; everything sent is kept. */
  async function browser(answer: 'yes' | 'no', f: (b: { sent: string[]; kept: Map<string, string>; asked: () => number }) => Promise<void>) {
    const sent: string[] = []
    const kept = new Map<string, string>()
    let asked = 0
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, String(v)), removeItem: (k: string) => void kept.delete(k) }
    const send = async (...a: unknown[]) => {
      for (const x of a) sent.push(x instanceof Blob ? await x.text() : typeof x === 'string' ? x : JSON.stringify(x))
    }
    const g: Record<string, unknown> = {
      window: Object.assign(new EventTarget(), { isSecureContext: true, innerWidth: 1280, screen: { width: 1280, height: 800 }, location: { search: '', pathname: '/gallery' }, setInterval: () => 0, setTimeout, clearTimeout }),
      document: Object.assign(new EventTarget(), { documentElement: {} }),
      location: { search: '', pathname: '/gallery' },
      localStorage: store,
      sessionStorage: { ...store },
      navigator: {
        userAgent: 'test',
        geolocation: {
          getCurrentPosition: (yes: (p: unknown) => void, no: (e: unknown) => void) => {
            asked++
            if (answer === 'yes') yes({ coords: REAL })
            else no({ code: 1 })
          },
        },
        sendBeacon: (url: string, body: unknown) => {
          void send(url, body)
          return true
        },
      },
      fetch: async (url: string, init?: RequestInit) => {
        await send(url, init ?? {})
        return new Response('{"ok":true,"version":"1"}', { headers: { 'content-type': 'application/json' } })
      },
    }
    const was = Object.fromEntries(Object.keys(g).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]))
    for (const [k, value] of Object.entries(g)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
    try {
      await f({ sent, kept, asked: () => asked })
    } finally {
      forgetPlace()
      for (const [k, d] of Object.entries(was)) {
        if (d) Object.defineProperty(globalThis, k, d)
        else delete (globalThis as Record<string, unknown>)[k]
      }
    }
  }

  it('is rounded to a tenth of a degree, kept on the device, sent nowhere and forgotten with one call', async () => {
    await browser('yes', async ({ sent, kept, asked }) => {
      const { startAnalytics, track } = await import('../../src/museum/analytics/tracker')
      const { reportError } = await import('../../src/museum/utils/errorReporter')
      const { useMuseum } = await import('../../src/museum/state/store')
      startAnalytics()
      useMuseum.getState().setPhase('entered')
      assert.equal(asked(), 0, 'nothing is asked before the press')

      assert.equal(await locate(), true)
      assert.equal(asked(), 1)
      assert.deepEqual(getPlace(), { lat: 48.2, lon: 16.4, name: '', exact: true })
      assert.deepEqual([...kept].filter(([, v]) => /48|16/.test(v)), [['clay.place.v1', '{"lat":48.2,"lon":16.4}']])

      // everything the page sends by itself afterwards: the visit's events, an error, the last beacon
      useMuseum.getState().setTimeMode('live')
      track('panel_open', { meta: { panel: 'light' } })
      reportError(new Error('a fault after the press'))
      await new Promise((r) => setTimeout(r, 20))
      window.dispatchEvent(new Event('pagehide'))
      await new Promise((r) => setTimeout(r, 20))
      assert.ok(sent.some((s) => s.includes('session_start')), 'the visit is reported')
      assert.ok(sent.some((s) => s.includes('a fault after the press')), 'the error is reported')
      for (const s of sent) assert.doesNotMatch(s, LEAKS)

      forgetPlace()
      assert.equal(kept.has('clay.place.v1'), false)
      assert.equal(getPlace().exact, false)
    })
  })

  it('changes nothing when it is refused', async () => {
    await browser('no', async ({ kept, asked }) => {
      const was = getPlace()
      assert.equal(await locate(), false)
      assert.equal(asked(), 1)
      assert.equal(getPlace(), was)
      assert.equal(kept.has('clay.place.v1'), false)
    })
  })

  it('is read only by the sun, the dial and the offers, none of which can send anything', () => {
    const files = ['src', 'app'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf-8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f).split(sep).join('/')))
    const text = new Map(files.map((f) => [f, readFileSync(f, 'utf-8')]))
    const those = (re: RegExp) => files.filter((f) => re.test(text.get(f)!)).sort()
    const imports = (f: string) => [...text.get(f)!.matchAll(/(?:from|import\() ?'([^']+)'/g)].map((m) => (m[1].startsWith('.') ? posix.join(posix.dirname(f), m[1]) : m[1]))
    const readers = files.filter((f) => imports(f).some((m) => m === 'src/museum/lighting/place' || m === 'src/museum/ui/usePlace')).sort()
    assert.deepEqual(readers, [
      'src/museum/architecture/CourtFloorMandala.tsx',
      'src/museum/lighting/NightLights.tsx',
      'src/museum/lighting/atmosphere/dayCurve.ts',
      'src/museum/lighting/timeOfDayState.ts',
      'src/museum/spectacle/overlays/atmosphere.tsx',
      'src/museum/state/store.ts',
      'src/museum/ui/DayDial.tsx',
      'src/museum/ui/PlaceRow.tsx',
      'src/museum/ui/usePlace.ts',
    ])
    for (const f of [...readers, 'src/museum/lighting/place.ts']) assert.doesNotMatch(text.get(f)!, /\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket|EventSource|new Image|\bapi\b\./, f)
    assert.deepEqual(those(/geolocation\./), ['src/museum/lighting/place.ts'])
    assert.deepEqual(those(/clay\.place\.v1/), ['src/museum/lighting/place.ts'])
    // the place of the drawn sun goes to nobody either
    assert.deepEqual(those(/sunState\.place|\.getPlace\(/), ['src/museum/lighting/NightLights.tsx', 'src/museum/lighting/timeOfDayState.ts'])
  })

  it('leaves no other town’s clock or name in the light', () => {
    const files = readdirSync('src/museum', { recursive: true, encoding: 'utf-8' }).filter((f) => /\.tsx?$/.test(f) && !/i18n/.test(f))
    for (const f of files) assert.doesNotMatch(readFileSync(join('src/museum', f), 'utf-8'), /KHARAGPUR|kharagpurTime|\bIST\b|night in Kharagpur|Kharagpur time/, f)
  })
})
