import { useEffect, useMemo, useRef, useState } from 'react'
import { useMuseum } from '../state/store'
import { isClosed } from '../sutradhar/rooms'
import { arriveIn, lookFrom, pointOn, spotIn } from '../navigation/mapSpot'
import { teleport, visitor } from '../state/visitor'
import { BENCHES, BENCH_SIZE, PODIUM, PODIUM_SLOTS, ZONES, zoneAt, type Zone, type ZoneId } from '../config/layout'
import { FLOOR_PLAN } from '../config/plan'
import { MUSEUM } from '../config/museum'
import { bringFirst } from '../models/modelDownload'
import { usePrecompileProgress } from '../effects/precompileProgress'
import { isRoomReady, wantRoom } from '../effects/roomReady'
import { stillToCome } from '../models/teamPiece'
import { IconMap, IconMinus } from './icons'
import { RoomName, useRoomNames } from './RoomName'
import { K, PLAN_OBJECTS } from './planRooms'
import { useLang, useT } from '../i18n'
import { zoneName } from '../i18n/content'
import { perchZone, usePerch } from '../navigation/perch'
import { setting } from '../sutradhar/settings'

/* ------------------------------------------------------------------ */
/* Travel fade (shared by minimap "go to" and HUD reset)               */
/* ------------------------------------------------------------------ */

const FADE_MS = 450
/** The veil is lifted after so long whatever is missing: a line that has failed does not keep anybody in the dark. */
const VEIL_MAX_MS = 25000
/** And not before this: the works of the room one arrives in are only then asked for, and counted. */
const VEIL_MIN_MS = 400
/** Down, up, or down with what is still to come: how many works, and how much of the way there is done (0 to 1). */
type Veil = boolean | { works: number; share: number }
type FadeListener = (on: Veil) => void
const fadeListeners = new Set<FadeListener>()
let travelling = false
/** The veil only waits for what stands where one is: a new place may take the old one's place. */
let waiting = false

/** The room one arrives in, if it has not been drawn yet: it is made ready behind the veil (effects/roomReady.ts). A headset is never left without a picture. */
function makeReady() {
  const room = zoneAt(visitor.x, visitor.z)?.id
  wantRoom(room && useMuseum.getState().sceneCompiled && !isRoomReady(room) && !window.__museum?.gl?.xr.isPresenting ? room : null)
}

/** Fade to warm white, run `move` while hidden, fade back. */
export function travel(move: () => void) {
  if (travelling) {
    if (!waiting) return
    move()
    bringFirst(visitor.x, visitor.z)
    makeReady()
    return
  }
  travelling = true
  if (fadeListeners.size === 0) {
    move()
    travelling = false
    return
  }
  fadeListeners.forEach((l) => l(true))
  window.setTimeout(() => {
    try {
      move()
    } finally {
      // what stands there may still be on its way in the first moments of a visit: the veil stays until it is here
      bringFirst(visitor.x, visitor.z)
      waiting = true
      makeReady()
      const from = performance.now()
      let began = from
      let all = 0, share = 0, at = ''
      const lift = () => {
        // first the room itself, with nothing drawn; then what still has to come over the line, as the pictures run again
        const { covered, done, total } = usePrecompileProgress.getState()
        if (covered) {
          if (isRoomReady(covered) || performance.now() - from > VEIL_MAX_MS) {
            wantRoom(null)
            began = performance.now()
          } else if (performance.now() - from > 700) fadeListeners.forEach((l) => l({ works: 0, share: total ? done / total : 0 }))
          window.setTimeout(lift, 120)
          return
        }
        const waited = performance.now() - began, left = stillToCome(visitor.x, visitor.z), to = `${visitor.x},${visitor.z}`
        // taken on to another place meanwhile: its own way begins
        if (to !== at) { at = to; all = left.bytes; share = 0 }
        if (waited < VEIL_MAX_MS && (left.works || waited < VEIL_MIN_MS)) {
          share = Math.max(share, all ? 1 - left.bytes / all : 0)
          if (waited > 700 && left.works) fadeListeners.forEach((l) => l({ works: left.works, share }))
          window.setTimeout(lift, 120)
          return
        }
        fadeListeners.forEach((l) => l(false))
        travelling = waiting = false
      }
      window.setTimeout(lift, 120)
    }
  }, FADE_MS)
}

export function TravelFade() {
  const [on, setOn] = useState<Veil>(false)
  const wait = typeof on === 'object' ? on : null
  const t = useT()
  useEffect(() => {
    fadeListeners.add(setOn)
    return () => {
      fadeListeners.delete(setOn)
    }
  }, [])
  return (
    <div className={`ui-fade${on ? ' is-on' : ''}`} aria-hidden={!wait}>
      {wait && (
        <div className="ui-fade__wait">
          <p role="status">{t(wait.works ? 'entry.phaseTextiles' : 'entry.phaseLight')}</p>
          <div className="ui-fade__bar" aria-hidden="true">
            <i style={{ transform: `scaleX(${wait.share})` }} />
          </div>
          {wait.works > 0 && <p aria-hidden="true">{t('hud.stillComing', { n: wait.works })}</p>}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Map geometry (from FLOOR_PLAN: the same paths the admin heatmap draws) */
/* ------------------------------------------------------------------ */

const B = FLOOR_PLAN.bounds

/** Plan aspect (width / height) — the SVG sizes itself from this. */
export const MAP_ASPECT = (B.maxX - B.minX) / (B.maxZ - B.minZ)

const VIEWBOX = `${B.minX} ${B.minZ} ${B.maxX - B.minX} ${B.maxZ - B.minZ}`

/** Polygon points of an oriented footprint (rotation about +y, three.js convention). */
function footprintPoints(x: number, z: number, rotationY: number, w: number, d: number) {
  const ux = Math.cos(rotationY)
  const uz = -Math.sin(rotationY)
  const hx = w / 2
  const hz = d / 2
  return [
    [-hx, -hz],
    [hx, -hz],
    [hx, hz],
    [-hx, hz],
  ]
    .map(([u, v]) => `${(x + u * ux - v * uz).toFixed(3)},${(z + u * uz + v * ux).toFixed(3)}`)
    .join(' ')
}

const CONE_LEN = 4.6 * K
const CONE_HALF = (34 * Math.PI) / 180
const CONE_PATH = `M0 0 L${-Math.sin(CONE_HALF) * CONE_LEN} ${-Math.cos(CONE_HALF) * CONE_LEN} A${CONE_LEN} ${CONE_LEN} 0 0 1 ${
  Math.sin(CONE_HALF) * CONE_LEN
} ${-Math.cos(CONE_HALF) * CONE_LEN} Z`

export function Minimap() {
  const phase = useMuseum((s) => s.phase)
  const mapOpen = useMuseum((s) => s.mapOpen)
  const setMapOpen = useMuseum((s) => s.setMapOpen)
  const selection = useMuseum((s) => s.selection)
  const inspecting = useMuseum((s) => s.inspecting)
  const markerRef = useRef<SVGGElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const t = useT()
  const lang = useLang()
  const size = setting('map', 'size')
  const floor = setting('map', 'floor')
  const here = setting('map', 'here')
  const letters = setting('map', 'letters')
  const { names, places } = useRoomNames(svgRef, lang, mapOpen && phase === 'entered', letters)
  const [current, setCurrent] = useState<ZoneId | undefined>(undefined)
  // on a perch (the Sky Rim, the balcony, the Sphere Well) the plan shows a badge at its place
  const perchOn = usePerch((s) => s.perch?.zone ?? null)
  const perchAnchor = perchOn ? (ZONES.find((z) => z.id === perchOn)?.anchor ?? [0, 0]) : null
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 720)

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth <= 720)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Per-frame marker update (no React re-render).
  useEffect(() => {
    if (!mapOpen || phase !== 'entered') return
    let raf = 0
    let lastZone: ZoneId | undefined
    let frame = 0
    const tick = () => {
      const g = markerRef.current
      if (g) {
        const deg = (-visitor.yaw * 180) / Math.PI
        g.setAttribute('transform', `translate(${visitor.x.toFixed(3)} ${visitor.z.toFixed(3)}) rotate(${deg.toFixed(2)})`)
      }
      if (frame++ % 15 === 0) {
        const z = perchZone() ?? zoneAt(visitor.x, visitor.z)?.id
        if (z !== lastZone) {
          lastZone = z
          setCurrent(z)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mapOpen, phase])

  const walls = useMemo(() => FLOOR_PLAN.walls.map((w) => <path key={w.id} className={`ui-map__wall ui-map__wall--${w.kind}`} d={w.d} />), [])

  const items = useMemo(
    () => [
      ...BENCHES.map((b) => (
        <polygon key={b.id} className="ui-map__bench" points={footprintPoints(b.x, b.z, b.along === 'x' ? 0 : Math.PI / 2, BENCH_SIZE.length, BENCH_SIZE.depth)} />
      )),
      ...PODIUM_SLOTS.map((p) => <polygon key={p.id} className="ui-map__podium" points={footprintPoints(p.x, p.z, p.rotationY, PODIUM.size * 1.6, PODIUM.size * 1.6)} />),
      ...PLAN_OBJECTS.map((o) => (
        <polygon
          key={o.id}
          className="ui-map__bench ui-map__object"
          points={footprintPoints(o.position[0], o.position[2], ((o.rotationDeg ?? 0) * Math.PI) / 180, o.footprint![0], o.footprint![1])}
        />
      )),
    ],
    [],
  )

  if (phase !== 'entered') return null

  /** To the very spot that was clicked; without one (a key), to where one arrives in the room. */
  const go = (z: Zone, click?: { x: number; z: number } | null) => {
    if (isClosed(z.id)) return
    const at = click ? spotIn(z, click.x, click.z) : null
    const a = at ? { ...at, yawDeg: lookFrom(at, visitor.yaw) } : arriveIn(z)
    travel(() => teleport(a.x, a.z, a.yawDeg))
    // the keys go to the museum again, whether the room was clicked or chosen with the keyboard: the arrows walk and Enter opens a work
    ;(document.activeElement as HTMLElement | SVGElement | null)?.blur()
    if (narrow) setMapOpen(false)
  }

  // On phones the map yields to the info sheet.
  const hiddenForSheet = narrow && (!!selection || !!inspecting)

  return (
    <div className="ui-map" style={hiddenForSheet ? { opacity: 0, pointerEvents: 'none' } : undefined}>
      {mapOpen ? (
        <div className="ui-map__card ui-panel ui-interactive" style={size === 1 ? undefined : { zoom: size }}>
          <div className="ui-map__head">
            <span className="ui-kicker">{t('map.title')}</span>
            <button type="button" className="ui-icon-btn" aria-label={t('map.hide')} onClick={() => setMapOpen(false)}>
              <IconMinus />
            </button>
          </div>
          <svg ref={svgRef} className="ui-map__svg" viewBox={VIEWBOX} style={{ aspectRatio: String(MAP_ASPECT), ['--map-aspect' as string]: String(MAP_ASPECT) }} role="group" aria-label={t('map.group')}>
            <defs>
              <radialGradient id="ui-map-cone" cx="0" cy="0" r={CONE_LEN} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#8a5a3b" stopOpacity="0.42" />
                <stop offset="1" stopColor="#8a5a3b" stopOpacity="0" />
              </radialGradient>
            </defs>

            {FLOOR_PLAN.zones.map((z) => (
              <path key={`f-${z.id}`} className={`ui-map__floor ui-map__floor--${z.id}`} d={z.d} style={floor ? { fill: floor } : undefined} />
            ))}
            <circle className="ui-map__oculus" cx={0} cy={0} r={MUSEUM.oculus.r} />

            {items}
            {walls}

            {FLOOR_PLAN.zones.map((pz) => {
              const z = ZONES.find((zz) => zz.id === pz.id)!
              const name = names.find((n) => n.room === z.id)
              const isCur = current === z.id
              return (
                <g key={z.id} className={`ui-map__zone-g${isCur ? ' is-current' : ''}`}>
                  <path
                    className={`ui-map__zone${isCur ? ' is-current' : ''}`}
                    d={pz.d}
                    role="button"
                    tabIndex={0}
                    aria-label={t(isClosed(z.id) ? 'rooms.closed' : 'map.goTo', { room: zoneName(z.id, lang) })}
                    aria-current={isCur ? 'location' : undefined}
                    aria-disabled={isClosed(z.id) || undefined}
                    onClick={(e) => go(z, pointOn(svgRef.current, e))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        go(z)
                      }
                    }}
                  >
                    <title>{t(isClosed(z.id) ? 'rooms.closed' : 'map.goTo', { room: zoneName(z.id, lang) })}</title>
                  </path>
                  {name && <RoomName name={name} place={places.get(z.id)} letters={letters} className={`ui-map__label${name.size >= 1 ? ' ui-map__label--room' : ''}`} />}
                </g>
              )
            })}

            {perchOn && perchAnchor && (
              <text className="ui-map__roof" x={perchAnchor[0]} y={perchOn === 'sky-rim' ? -MUSEUM.oculus.r - 0.9 * K : perchAnchor[1]}>
                {zoneName(perchOn, lang, true)}
              </text>
            )}

            <g ref={markerRef} style={{ pointerEvents: 'none' }}>
              <path className="ui-map__cone" d={CONE_PATH} />
              <circle className="ui-map__dot" r={0.5 * K} style={here ? { fill: here } : undefined} />
            </g>

            <g transform={`translate(${B.minX + 1.6} ${B.minZ + 1.8}) scale(2.2)`} aria-hidden="true">
              <path d="M0 -0.42 L0.2 0.18 L0 0.06 L-0.2 0.18 Z" fill="#6f665c" />
              <text className="ui-map__north" y={0.78}>
                N
              </text>
            </g>
          </svg>
        </div>
      ) : (
        <button type="button" className="ui-map__toggle ui-panel" aria-label={t('map.show')} onClick={() => setMapOpen(true)}>
          <IconMap />
          <span>{t('map.button')}</span>
        </button>
      )}
    </div>
  )
}
