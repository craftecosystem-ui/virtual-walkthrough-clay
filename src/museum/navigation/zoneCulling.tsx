/**
 * Zone-based render culling.
 *
 * Each space's content is wrapped in <ZoneGroup zones={[...]}>. Every frame the visitor's
 * zone is resolved and zoneSets.ts gives the set of zones that can be seen from it (through
 * openings and round the free-standing walls) and from the very place (sight.ts); groups outside
 * that set are hidden — no draw calls, no shadow casting. Near a zone edge the set of the zone
 * being entered is merged in, and what comes into sight within a metre is there already, so
 * nothing pops. Zones are tested by their real footprint (arc sectors, polygons), and only zones
 * visible from the current one count as "being entered", so a zone behind a wall never leaks in.
 * A room comes into the picture only when it has been drawn once out of sight (effects/roomReady.ts), whatever the way there.
 * Of the rooms so shown, the visitor's own picture draws what the walls leave in sight (clip.ts).
 */
import { stand } from '../sutradhar/settings'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { ZONES, ZONE_VISIBILITY, zoneDistance, type ZoneId } from '../config/layout'
import { visitor } from '../state/visitor'
import { requestShadowRefresh } from '../lighting/SkyAndSun'
import { clipTo, culling, unclip } from './clip'
import { perchZone } from './perch'
import { drawnFrom, drawnZones, listedZones, zoneOn } from './zoneSets'
import { awaitRooms, everythingReady, isHeld, isRoomReady } from '../effects/roomReady'
import { useMuseum } from '../state/store'

const groups = new Map<THREE.Group, ZoneId[]>()
let visible = new Set<ZoneId>(ZONES.map((z) => z.id))
let current: ZoneId | null = null
/** How often rooms have come into the picture that were not in the one before (effects/OnePassAtATime.tsx). */
export const cameIntoSight = { times: 0 }

function applyVisibility() {
  for (const [g, zones] of groups) g.visible = zones.some((z) => visible.has(z))
}

/** Show every zone regardless of the visitor (e.g. the arrival flight over the roofs). */
let forceAll = false
export function setCullingOverride(all: boolean) {
  forceAll = all
}

/** While rooms are shown for an off-screen draw, which wants them whole, also where it looks through the visitor's camera. */
let borrowed = false

/** The rooms seen from where the visitor is. */
function seenNow(): Set<ZoneId> {
  const perched = perchZone(), here = perched ?? zoneOn(visitor.x, visitor.z)
  if (here) current = here
  return (perched || culling.mode === 'lists' ? listedZones : drawnZones)(current, visitor.x, visitor.z)
}

/** A room further off than this (m), a glimpse through an opening, is waited for by nobody: it is there when it is ready. */
const GLIMPSE_M = 30
const wanting = (seen: Set<ZoneId>, x: number, z: number) => ZONES.filter((q) => seen.has(q.id) && !isRoomReady(q.id) && zoneDistance(q, x, z) < GLIMPSE_M).map((q) => q.id)

/** Whether somebody walking must not go on to this place yet: a room near by that is seen from there is not ready. It is made ready before all others. */
export function holdBefore(x: number, z: number): boolean {
  if (everythingReady() || !useMuseum.getState().sceneCompiled) return false
  const missing = wanting(drawnFrom(x, z), x, z)
  if (missing.length || isHeld()) awaitRooms(missing, true)
  return missing.length > 0
}

/** Those of them that may be in the picture; for the others the visitor waits behind the veil (set down there; on foot nobody comes so far, `holdBefore`). A headset is never left without a picture. */
function gated(seen: Set<ZoneId>, presenting: boolean): Set<ZoneId> {
  if (presenting || !useMuseum.getState().sceneCompiled) return seen
  if (everythingReady()) return seen
  const missing = wanting(seen, visitor.x, visitor.z)
  if (missing.length || !isHeld()) awaitRooms(missing)
  return new Set([...seen].filter(isRoomReady))
}

/** At once after a move, before the next picture: whether there is something to wait for where one is now. */
export const waitWhereOneIs = () => void gated(seenNow(), !!window.__museum?.gl?.xr.isPresenting)

export function ZoneCuller({ enabled = true }: { enabled?: boolean }) {
  const last = useRef('')
  const stood = useRef<ZoneId | null>(null)
  const scene = useThree((s) => s.scene)
  const get = useThree((s) => s.get)
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    if (!enabled) return
    const before = scene.onBeforeRender
    const after = scene.onAfterRender
    scene.onBeforeRender = (gl, s, camera, ...rest) => {
      // a mirror is drawn in the middle of the picture, whose own list is made by then: it looks from elsewhere
      unclip()
      before.call(scene, gl, s, camera, ...rest)
      const { shadowMap, xr } = gl as THREE.WebGLRenderer
      if (culling.mode !== 'clipped' || forceAll || borrowed || !current || perchZone() || camera !== get().camera || xr?.isPresenting) return
      // the shadows of what is out of sight fall into it
      if (shadowMap.enabled && (shadowMap.needsUpdate || shadowMap.autoUpdate)) return
      clipTo(camera, groups, current)
    }
    scene.onAfterRender = (...a) => {
      unclip()
      after.apply(scene, a)
    }
    return () => {
      unclip()
      scene.onBeforeRender = before
      scene.onAfterRender = after
    }
  }, [scene, get, enabled])
  useFrame(() => {
    const perched = perchZone()
    const here = perched ?? zoneOn(visitor.x, visitor.z)
    if (here && here !== stood.current) stand({ room: (stood.current = here) })
    if (!enabled || forceAll) {
      if (last.current !== 'all') {
        visible = new Set(ZONES.map((z) => z.id))
        applyVisibility()
        last.current = 'all'
      }
      return
    }
    const set = gated(seenNow(), !!gl.xr?.isPresenting)
    const key = [...set].sort().join(',')
    if (key !== last.current) {
      // the shadow maps are drawn anew for what comes, not for what goes: its shadows fall where nobody looks
      const more = [...set].some((z) => !visible.has(z))
      last.current = key
      visible = set
      applyVisibility()
      if (more) {
        requestShadowRefresh(2)
        cameIntoSight.times++
      }
    }
  })
  return null
}

/** Render children only while one of `zones` is visible from the visitor's position. */
export function ZoneGroup({ zones, children }: { zones: ZoneId[]; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const key = zones.join(',')
  useLayoutEffect(() => {
    const g = ref.current
    if (!g) return
    groups.set(g, key.split(',') as ZoneId[])
    g.visible = (key.split(',') as ZoneId[]).some((z) => visible.has(z))
    return () => {
      groups.delete(g)
    }
  }, [key])
  return <group ref={ref}>{children}</group>
}

export function isZoneVisible(z: ZoneId) {
  return visible.has(z)
}

/**
 * Temporarily show exactly the zones listed for `zone` (the given zones for a list, every zone for null), run `fn`,
 * then restore the visitor's culling set. Used for off-screen captures (probes, path tracing).
 */
export function withZonesVisible<T>(zone: ZoneId | readonly ZoneId[] | null, fn: () => T): T {
  const saved = visible
  const outer = borrowed
  borrowed = true
  visible = new Set<ZoneId>(zone === null ? ZONES.map((z) => z.id) : typeof zone === 'string' ? (ZONE_VISIBILITY[zone] ?? [zone]) : zone)
  applyVisibility()
  try {
    return fn()
  } finally {
    borrowed = outer
    visible = saved
    applyVisibility()
  }
}

/**
 * Lights that zone culling must never hide. three.js counts only the lights it reaches when it draws, and builds
 * every lit program for those counts: a light inside a culled zone group made every material in view recompile
 * whenever its zone came into view, or a shader warm-up showed every zone (the theatre's screen spill, seen from
 * both Parikrama walks, froze the museum for a minute the first time). The children are drawn under the scene's
 * root, following this element's place in the tree, so the light count never changes; their owner dims them.
 */
export function Unculled({ children }: { children: ReactNode }) {
  const scene = useThree((s) => s.scene)
  const anchor = useRef<THREE.Group>(null)
  const holder = useMemo(() => {
    const g = new THREE.Group()
    g.name = 'unculled'
    g.matrixAutoUpdate = false
    return g
  }, [])
  useLayoutEffect(() => {
    scene.add(holder)
    return () => {
      holder.removeFromParent()
    }
  }, [scene, holder])
  useFrame(() => {
    const a = anchor.current
    if (!a) return
    a.updateWorldMatrix(true, false)
    if (!holder.matrix.equals(a.matrixWorld)) {
      holder.matrix.copy(a.matrixWorld)
      holder.matrixWorldNeedsUpdate = true
    }
  })
  return (
    <>
      <group ref={anchor} />
      {createPortal(children, holder)}
    </>
  )
}
