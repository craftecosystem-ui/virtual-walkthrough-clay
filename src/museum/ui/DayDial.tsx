/**
 * DAY DIAL (SPECTACLE F9) — today's real sun over the visitor's place, drawn as its path: elevation through
 * the 24 hours, the horizon, sunrise and sunset. The sun rides the curve at the time being
 * shown; drag it (or use the keys) and the light follows, the patch sweeping across the court.
 *
 * The clock is the visitor's own. A slider for assistive technology: arrows ±15 min, Page Up/Down ±1 h, Home / End to sunrise /
 * sunset, where there is one that day. Dragging holds a manual time; "Live sun" (in AtmosphereMenu) returns to the clock.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { figuresIn, useLang, useT } from '../i18n'
import { clockLabel, hoursNow, noonElevation, sunAt, sunriseSunset, today } from '../lighting/atmosphere/dayCurve'
import { useMuseum } from '../state/store'
import { useAtmosText } from './atmosphereText'
import { usePlace } from './usePlace'

const W = 248
const H = 112
const PAD = 12
const HORIZON = 80
/** px per degree of elevation (above and below the horizon). */
const KY = 0.5

const xOf = (h: number) => PAD + ((((h % 24) + 24) % 24) / 24) * (W - 2 * PAD)
/** Half the room a sunrise or sunset label takes. */
const LABEL = 14

const yOf = (el: number) => HORIZON - Math.max(-58, Math.min(90, el)) * KY

export function DayDial({ disabled = false, label }: { disabled?: boolean; label: string }) {
  const tx = useAtmosText()
  const t = useT()
  const lang = useLang()
  const place = usePlace()
  const mode = useMuseum((s) => s.timeMode)
  const held = useMuseum((s) => s.dayHours)
  const setDayHours = useMuseum((s) => s.setDayHours)
  // the live clock moves: re-read it every 30 s
  const [now, setNow] = useState(() => hoursNow())
  useEffect(() => {
    if (mode !== 'live') return
    setNow(hoursNow())
    const id = window.setInterval(() => setNow(hoursNow()), 30000)
    return () => window.clearInterval(id)
  }, [mode])
  const hours = mode === 'live' ? now : held

  const date = today().getTime()
  const { path, dayFill, ends, still } = useMemo(() => {
    const day = new Date(date)
    // from midnight to midnight: the wrapped 24:00 belongs at the right edge
    const pts = Array.from({ length: 97 }, (_, i) => [PAD + (i / 96) * (W - 2 * PAD), yOf(sunAt(day, i / 4, place).elevationDeg)])
    const line = (ps: number[][]) => ps.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join('')
    const { rise, set } = sunriseSunset(day, place)
    const up = noonElevation(day, place) > 0
    const fill = up ? `M${PAD} ${HORIZON}${line(pts.map(([x, y]) => [x, Math.min(HORIZON, y)]))}L${W - PAD} ${HORIZON}Z` : ''
    const ends = [
      { h: rise, name: 'sunrise' as const },
      { h: set, name: 'sunset' as const },
    ].flatMap((e) => (e.h === null ? [] : [{ h: e.h, name: e.name, x: xOf(e.h), at: xOf(e.h) }]))
    // a very short day or night: the two times stand side by side
    const [l, r] = [...ends].sort((p, q) => p.x - q.x)
    if (l && r) {
      const apart = Math.max(0, 2 * LABEL - (r.x - l.x)) / 2
      l.at = Math.min(Math.max(LABEL, l.x - apart), W - 3 * LABEL)
      r.at = Math.min(W - LABEL, Math.max(r.x + apart, l.at + 2 * LABEL))
    }
    return { path: `M${line(pts).slice(1)}`, dayFill: fill, ends, still: ends.length ? null : up ? ('place.alwaysUp' as const) : ('place.neverUp' as const) }
  }, [date, place])
  const day = new Date(date)

  const sun = sunAt(day, hours, place)
  const sx = xOf(hours)
  const sy = yOf(sun.elevationDeg)
  const up = sun.elevationDeg > -0.8

  const svg = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)
  const fromPointer = (e: PointerEvent) => {
    const r = svg.current?.getBoundingClientRect()
    if (!r) return
    const x = ((e.clientX - r.left) / r.width) * W
    const h = Math.min(23.99, Math.max(0, ((x - PAD) / (W - 2 * PAD)) * 24))
    setDayHours(Math.round(h * 12) / 12)
  }
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (disabled) return
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    fromPointer(e)
  }
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (dragging.current) fromPointer(e)
  }
  const onUp = () => {
    dragging.current = false
  }
  const onKey = (e: KeyboardEvent) => {
    if (disabled) return
    const step = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 1, PageDown: -1 }[e.key]
    let h: number | null = step !== undefined ? hours + step : null
    if (e.key === 'Home') h = ends.find((n) => n.name === 'sunrise')?.h ?? null
    if (e.key === 'End') h = ends.find((n) => n.name === 'sunset')?.h ?? null
    if (h === null) return
    e.preventDefault()
    e.stopPropagation()
    setDayHours(h)
  }

  // one city has its name in every language; elsewhere the clock is named instead
  const whose = mode !== 'live' ? t('place.chosen') : place.exact ? t('place.here') : place.name === 'Kolkata' ? t('place.near', { place: t('place.kolkata') }) : t('place.yours')

  return (
    <div className="ui-daydial" data-disabled={disabled || undefined}>
      <div className="ui-daydial__clock" aria-hidden="true">
        <span className="ui-daydial__time">{figuresIn(lang, clockLabel(hours))}</span>
        <small>{whose}</small>
      </div>
      <svg
        ref={svg}
        className="ui-daydial__svg"
        viewBox={`0 0 ${W} ${H}`}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={24}
        aria-valuenow={Math.round(hours * 100) / 100}
        aria-valuetext={figuresIn(lang, clockLabel(hours))}
        aria-disabled={disabled || undefined}
        aria-describedby="ui-daydial-help"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <defs>
          <linearGradient id="ui-daydial-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e0a06a" stopOpacity="0.38" />
            <stop offset="1" stopColor="#c96a58" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        {dayFill && <path d={dayFill} fill="url(#ui-daydial-sky)" />}
        <line x1={PAD} x2={W - PAD} y1={HORIZON} y2={HORIZON} className="ui-daydial__horizon" />
        <path d={path} className="ui-daydial__path" />
        {ends.map((e) => (
          <g key={e.name}>
            <line x1={e.x} x2={e.x} y1={HORIZON - 4} y2={HORIZON + 4} className="ui-daydial__tick" />
            <text x={e.at.toFixed(1)} y={HORIZON + 18} textAnchor="middle" className="ui-daydial__label">
              {figuresIn(lang, clockLabel(e.h))}
            </text>
            <title>{tx(e.name)}</title>
          </g>
        ))}
        {still && (
          <text x={W / 2} y={HORIZON + 18} textAnchor="middle" className="ui-daydial__label">
            {t(still)}
          </text>
        )}
        {/* the sun (or, below the horizon, the moon's cue: a hollow disc) */}
        <circle cx={sx} cy={sy} r={up ? 10 : 7} className={up ? 'ui-daydial__halo' : 'ui-daydial__halo ui-daydial__halo--night'} />
        <circle cx={sx} cy={sy} r={up ? 5.5 : 4.5} className={up ? 'ui-daydial__sun' : 'ui-daydial__sun ui-daydial__sun--night'} />
      </svg>
      <p id="ui-daydial-help" className="ui-sr">
        {tx('dialHelp')}
      </p>
    </div>
  )
}
