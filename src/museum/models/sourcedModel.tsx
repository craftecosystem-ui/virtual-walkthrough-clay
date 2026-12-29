/**
 * 'sourced-model' — a 3D model found online (Poly Haven, Smithsonian Open Access, Wikimedia
 * Commons), optimised by scripts/optimize-sourced.mjs and named by its registry slug
 * (config/sourcedRegistry.generated.ts). GRAND §5.2.
 *
 *   slug    registry key; the model, its size and its credit come from the registry
 *   finish  'asis' keeps the file's own materials; a clay finish (materials/sourcedFinish.ts)
 *           dresses an untextured scan in one of the pavilion's bodies
 *   lod     true: LOD0 near the visitor, LOD1 beyond the tier's radius (Low: LOD1, but for the labelled works nearest to the visitor; copiesFile.ts)
 *
 * The object's height (config.height, else the registry's) fits the model; origin at the base
 * centre, front +z as authored.
 *
 * Loading never shows a hole: until the GLB arrives (or if it fails) a soft clay silhouette of
 * the registry's bounding box stands in its place. Files stream by zone: the models of the
 * visitor's zone and of the zones seen from it load first, the entrance's during the entry
 * screen, the rest once the visit has settled (`SourcedStreamer`, mounted by the crafts mount).
 *
 * Three or more plain (non-interactive) placements of one slug and finish are drawn as one
 * instanced mesh per part (`SourcedBatches`); their own objects then draw nothing.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import * as THREE from 'three'
import { ZONE_VISIBILITY, zoneAt, type ZoneId } from '../config/layout'
import { SCENE_OBJECTS, type SceneObjectConfig } from '../config/objects'
import { SOURCED_REGISTRY, type SourcedEntry } from '../config/sourcedRegistry.generated'
import type { QualityTier } from '../config/quality'
import { sourcedFinishMaterial } from '../materials/sourcedFinish'
import { injectAtmosphereTree } from '../lighting/atmosphere/inject'
import { clipCopies } from '../navigation/clip'
import { ZoneGroup } from '../navigation/zoneCulling'
import { perchZone } from '../navigation/perch'
import { seenFrom } from '../navigation/sight'
import { useMuseum } from '../state/store'
import { visitor } from '../state/visitor'
import { ErrorBoundary } from '../utils/ErrorBoundary'
import { GLTFModel, preloadModel, useMergedModel } from './GLTFModel'
import { copiesFile, fullWithin, more, nearestWhole } from './copiesFile'
import { lathe } from './kit'
import { tinted, useModelMaterials } from './modelMaterials'
import { InMuseumScene } from './sceneContext'
import { str, type ModelProps } from './types'

/* ------------------------------------------------------------------ */
/* Registry helpers                                                    */
/* ------------------------------------------------------------------ */

export const sourcedOf = (slug: string | undefined): SourcedEntry | undefined => (slug ? SOURCED_REGISTRY[slug] : undefined)

/** Authored (registry) height of a slug, metres. */
export const sourcedHeight = (e: SourcedEntry) => e.bbox[4] - e.bbox[1]

/** Footprint [x, z] of a slug at `height` (default its own). */
export function sourcedFootprint(e: SourcedEntry, height = sourcedHeight(e)): [number, number] {
  const s = height / sourcedHeight(e)
  return [(e.bbox[3] - e.bbox[0]) * s, (e.bbox[5] - e.bbox[2]) * s]
}

/* ------------------------------------------------------------------ */
/* Zone streaming                                                      */
/* ------------------------------------------------------------------ */

/** Zones whose sourced models may load now; null = all of them. */
let wanted: Set<ZoneId> | null = new Set<ZoneId>(['entrance-court', 'annex'])
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function want(zones: Iterable<ZoneId>) {
  if (!wanted) return
  let grew = false
  for (const z of zones)
    if (!wanted.has(z)) {
      wanted.add(z)
      grew = true
    }
  if (grew) {
    // every url of the newly wanted zones starts loading at once (the components mount next)
    wanted = new Set(wanted)
    emit()
  }
}

function wantAll() {
  if (!wanted) return
  wanted = null
  emit()
}

/** Whether a model in `zone` may load (always, outside the museum scene). */
export function useStreamed(zone: ZoneId, inScene: boolean): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !inScene || wanted === null || wanted.has(zone),
    () => false,
  )
}

/**
 * Keeps the wanted set in step with the visitor: the zone they stand in (or ride a perch in) and
 * every zone seen from it or from the very place. Some seconds after Enter, once the first rooms have arrived, it lets
 * the rest load.
 */
export function SourcedStreamer() {
  const phase = useMuseum((s) => s.phase)
  const acc = useRef(0)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.4 || wanted === null) return
    acc.current = 0
    const here = perchZone() ?? zoneAt(visitor.x, visitor.z)?.id
    if (here) want(ZONE_VISIBILITY[here] ?? [here])
    if (!perchZone()) want(seenFrom(visitor.x, visitor.z))
  })
  useEffect(() => {
    if (phase !== 'entered') return
    const t = setTimeout(() => {
      const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
      if (idle) idle(wantAll, { timeout: 4000 })
      else wantAll()
    }, 9000)
    return () => clearTimeout(t)
  }, [phase])
  return null
}

/** For tests and shots: load everything now. */
export function streamAllSourced() {
  wantAll()
}

/* ------------------------------------------------------------------ */
/* Load queue: a room's scans arrive one or two at a time               */
/* ------------------------------------------------------------------ */

/**
 * A model's file is parsed (meshopt), its textures uploaded and its programs compiled on the main thread: when a
 * room's forty scans (the Wine Hall) or, nine seconds after Enter, every remaining zone's started at once, the
 * frame stopped for seconds. Loads take a ticket: at most MAX_LOADING at a time, the nearest to the visitor
 * first; each gives its ticket back once it is compiled and shown (`Shown`), or after TICKET_MAX_MS.
 */
const MAX_LOADING = 2
const TICKET_MAX_MS = 15000
const waiting = new Map<string, { x: number; z: number; grant: () => void }>()
const loading = new Map<string, number>()
/** Keys loaded once already: the file is in the cache, a remount needs no ticket. */
const loadedKeys = new Set<string>()

function pump() {
  const now = performance.now()
  for (const [k, t] of loading) if (now - t > TICKET_MAX_MS) loading.delete(k)
  while (loading.size < MAX_LOADING && waiting.size) {
    let best = ''
    let bd = Infinity
    for (const [k, w] of waiting) {
      const d = Math.hypot(w.x - visitor.x, w.z - visitor.z)
      if (d < bd) {
        bd = d
        best = k
      }
    }
    const w = waiting.get(best)!
    waiting.delete(best)
    loading.set(best, now)
    w.grant()
  }
}

function giveBack(key: string) {
  loadedKeys.add(key)
  if (loading.delete(key)) pump()
}

/** Whether the load named `key` may start (always once loaded, or when `queued` is false). */
function useLoadTicket(key: string, position: [number, number, number], active: boolean, queued: boolean): boolean {
  const [granted, setGranted] = useState(() => !queued || loadedKeys.has(key))
  useEffect(() => {
    if (!active || granted || !queued) return
    waiting.set(key, { x: position[0], z: position[2], grant: () => setGranted(true) })
    pump()
    const retry = setInterval(pump, 1000)
    return () => {
      clearInterval(retry)
      waiting.delete(key)
    }
  }, [key, active, granted, queued, position])
  // unmounted while loading: the ticket goes back
  useEffect(() => () => giveBack(key), [key])
  return granted || !queued
}

/**
 * Shows its children only once their programs are compiled (KHR_parallel_shader_compile, off the main thread), the
 * shared light engine patched in first (lighting/atmosphere/inject.ts): a streamed model never compiles on its first
 * draw. Then it hands its load ticket back and says so (`onReady`). `show: false` keeps it ready but undrawn.
 */
function Shown({ ticket, show = true, onReady, children }: { ticket: string; show?: boolean; onReady?: () => void; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const [ready, setReady] = useState(false)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => {
    const g = ref.current
    if (!g) return
    let live = true
    const done = () => {
      if (!live) return
      setReady(true)
      onReady?.()
      giveBack(ticket)
    }
    try {
      injectAtmosphereTree(g, gl)
      // compileAsync walks visible objects, synchronously, before its promise: hidden again right after
      g.visible = true
      const p = gl.compileAsync(g, camera, scene)
      g.visible = false
      p.then(done, done)
    } catch {
      done()
    }
    return () => {
      live = false
    }
  }, [gl, scene, camera, ticket, onReady])
  // after the compile above, in the same commit or a later one
  useLayoutEffect(() => {
    if (ref.current) ref.current.visible = ready && show
  }, [ready, show])
  return <group ref={ref}>{children}</group>
}

/* ------------------------------------------------------------------ */
/* Fallback: a soft clay silhouette of the bounding box                */
/* ------------------------------------------------------------------ */

const silhouettes = new Map<string, THREE.BufferGeometry>()

function silhouette(e: SourcedEntry, h: number): THREE.BufferGeometry {
  const [w, d] = sourcedFootprint(e, h)
  const key = `${w.toFixed(3)}|${d.toFixed(3)}|${h.toFixed(3)}`
  let g = silhouettes.get(key)
  if (!g) {
    const r = Math.max(0.02, Math.min(w, d) / 2)
    g = lathe(
      [
        [0, 0],
        [r * 0.78, 0],
        [r, h * 0.32],
        [r * 0.9, h * 0.7],
        [r * 0.62, h * 0.94],
        [r * 0.5, h],
        [0, h],
      ],
      20,
    )
    // an oval plan for long pieces (reliefs, benches)
    g.scale(w / Math.min(w, d), 1, d / Math.min(w, d))
    silhouettes.set(key, g)
  }
  return g
}

function Silhouette({ entry, height }: { entry: SourcedEntry; height: number }) {
  const m = useModelMaterials()
  const geo = silhouette(entry, height)
  const mat = tinted(m.terracotta, '#a98a72', { roughness: 1, transparent: true, opacity: 0.55, depthWrite: false })
  return <mesh geometry={geo} material={mat} />
}

/* ------------------------------------------------------------------ */
/* The model                                                           */
/* ------------------------------------------------------------------ */

/** Ids of the objects drawn by a batch (they render nothing themselves). */
const batched = new Set<string>()
let plan: Batch[] | null = null

/** The scene's batches, planned once from SCENE_OBJECTS (after the content has loaded). */
function batchPlan(): Batch[] {
  if (!plan) {
    plan = planBatches(SCENE_OBJECTS)
    for (const b of plan) for (const o of b.members) batched.add(o.id)
  }
  return plan
}

export function SourcedModel({ config }: ModelProps) {
  const inScene = useContext(InMuseumScene)
  const entry = sourcedOf(str(config, 'slug', ''))
  if (!entry) return <SlugMissing config={config} />
  if (inScene && (batchPlan(), batched.has(config.id))) return null
  return <SourcedResolved config={config} entry={entry} inScene={inScene} />
}

/** An unknown slug (a curator's typo, a model not yet optimised): the plain clay mass. */
function SlugMissing({ config }: ModelProps) {
  const m = useModelMaterials()
  const h = config.height ?? 0.4
  const [w, d] = config.footprint ?? [h * 0.6, h * 0.6]
  return (
    <mesh position={[0, h / 2, 0]} material={tinted(m.terracotta, '#a98a72', { roughness: 1 })}>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  )
}

function SourcedResolved({ config, entry, inScene }: { config: SceneObjectConfig; entry: SourcedEntry; inScene: boolean }) {
  const tier = useMuseum((s) => s.tier)
  const finish = str(config, 'finish', entry.finish)
  const material = useMemo(() => sourcedFinishMaterial(finish, tier), [finish, tier])
  const height = config.height ?? sourcedHeight(entry)
  const lodOn = config.props?.lod !== false
  const streamed = useStreamed(config.zone as ZoneId, inScene)
  const onLow = tier === 'low' && inScene && lodOn
  const near = useNear(config.position, inScene && lodOn ? fullWithin(tier, height, !!config.interactive) : Infinity, onLow && config.interactive ? config.id : null, more(entry))
  // in the museum each file waits its turn (the load queue above); the inspection viewer loads at once
  const k1 = `${entry.lod1}|${config.id}`
  const k0 = `${entry.url}|${config.id}`
  const go1 = useLoadTicket(k1, config.position, streamed, inScene)
  const go0 = useLoadTicket(k0, config.position, streamed && near, inScene)
  // the pieces on show (labelled) each get a key light of their own; scenery (heads, tools, trees) does not
  const keyed = inScene && !!config.interactive
  const fallback = <Silhouette entry={entry} height={height} />
  // both levels stay mounted once loaded, and the finer one takes over only when it is ready to be drawn: the piece
  // is never missing for a frame, and coming back to it loads and compiles nothing
  const [fineReady, setFineReady] = useState(false)
  const onFine = useCallback(() => setFineReady(true), [])
  const [fineAsked, setFineAsked] = useState(false)
  if (near && go0 && !fineAsked) setFineAsked(true)
  const fine = useRef<THREE.Group>(null)
  // on Low what one has walked away from gives its pictures and its shape back to the graphics chip; they are there again when wanted
  useEffect(() => {
    if (!onLow || near || !fineReady) return
    const t = window.setTimeout(() => letGo(fine.current, !material), 4000)
    return () => window.clearTimeout(t)
  }, [onLow, near, fineReady, material])
  if (!streamed || !go1) return fallback
  return (
    <>
      <Loaded fallback={near && fineReady ? null : fallback} ticket={k1}>
        <Shown ticket={k1} show={!(near && fineReady)}>
          <GLTFModel url={entry.lod1} height={height} material={material} keyLight={keyed} />
        </Shown>
      </Loaded>
      {fineAsked && (
        <Loaded fallback={null} ticket={k0}>
          <group ref={fine}>
            <Shown ticket={k0} show={near} onReady={onFine}>
              <GLTFModel url={entry.url} height={height} material={material} keyLight={keyed} />
            </Shown>
          </group>
        </Loaded>
      )}
    </>
  )
}

function Loaded({ fallback, children, ticket }: { fallback: ReactNode; children: ReactNode; ticket: string }) {
  return (
    // a file that fails gives its load ticket back too
    <ErrorBoundary fallback={<GiveBack ticket={ticket}>{fallback}</GiveBack>}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ErrorBoundary>
  )
}

function GiveBack({ ticket, children }: { ticket: string; children: ReactNode }) {
  useEffect(() => giveBack(ticket), [ticket])
  return <>{children}</>
}

/** Frees what a model holds on the graphics chip. `maps`: the file's own pictures too; a clay finish is shared and stays. */
function letGo(group: THREE.Group | null, maps: boolean) {
  group?.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    if (!maps) return
    const m = mesh.material as THREE.MeshStandardMaterial
    for (const map of new Set([m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap])) map?.dispose()
  })
}

/** On Low: the works that would show their full file, and those that do. */
const wanting = new Map<string, { position: [number, number, number]; within: number; more: number }>()
let whole: ReadonlySet<string> = new Set()
let chosenAt = -Infinity
function wholeOnLow(id: string, eye: THREE.Vector3): boolean {
  const now = performance.now()
  if (now - chosenAt > 250) {
    chosenAt = now
    whole = nearestWhole([...wanting].map(([k, w]) => ({ id: k, d: Math.hypot(eye.x - w.position[0], eye.y - w.position[1], eye.z - w.position[2]), within: w.within, more: w.more })), whole)
  }
  return whole.has(id)
}

/**
 * Within `radius` of the camera (checked a few times a second, with 1 m of hysteresis). `share`: the work's name where
 * the nearest ones share a limit (Low), and `adds` what it takes of it.
 */
function useNear(position: [number, number, number], radius: number, share: string | null, adds: number): boolean {
  const camera = useThree((s) => s.camera)
  const [px, py, pz] = position
  useEffect(() => {
    if (!share) return
    wanting.set(share, { position: [px, py, pz], within: radius, more: adds })
    return () => void wanting.delete(share)
  }, [share, px, py, pz, radius, adds])
  const [near, setNear] = useState(() => radius === Infinity || (!share && Math.hypot(camera.position.x - position[0], camera.position.z - position[2]) < radius))
  const acc = useRef(Math.random() * 0.3)
  const state = useRef(near)
  useFrame((_, dt) => {
    if (radius === Infinity) {
      if (!state.current) setNear((state.current = true))
      return
    }
    acc.current += dt
    if (acc.current < 0.3) return
    acc.current = 0
    const d = Math.hypot(camera.position.x - position[0], camera.position.y - position[1], camera.position.z - position[2])
    const next = share ? wholeOnLow(share, camera.position) : state.current ? d < radius + 1 : d < radius
    if (next !== state.current) setNear((state.current = next))
  })
  return near
}

/* ------------------------------------------------------------------ */
/* Instance batches                                                    */
/* ------------------------------------------------------------------ */

interface Batch {
  key: string
  entry: SourcedEntry
  finish: string
  members: SceneObjectConfig[]
  zones: ZoneId[]
}

/** Group the plain sourced placements of `objects` (≥ 3 of one slug and finish) into batches. */
export function planBatches(objects: readonly SceneObjectConfig[]): Batch[] {
  const groups = new Map<string, Batch>()
  for (const o of objects) {
    if (o.kind !== 'sourced-model' || o.interactive || o.inspectable) continue
    const entry = sourcedOf(str(o, 'slug', ''))
    if (!entry) continue
    const finish = str(o, 'finish', entry.finish)
    const key = `${str(o, 'slug', '')}|${finish}`
    let b = groups.get(key)
    if (!b) groups.set(key, (b = { key, entry, finish, members: [], zones: [] }))
    b.members.push(o)
    if (!b.zones.includes(o.zone)) b.zones.push(o.zone)
  }
  return [...groups.values()].filter((b) => b.members.length >= 3)
}

/** Draws every batch of the scene's objects; their objects step aside. Mount once, inside the scene. */
export function SourcedBatches() {
  const batches = batchPlan()
  return (
    <group name="sourced-batches">
      {batches.map((b) => (
        <ZoneGroup key={b.key} zones={b.zones}>
          <BatchStream batch={b} />
        </ZoneGroup>
      ))}
    </group>
  )
}

function BatchStream({ batch }: { batch: Batch }) {
  // a batch spans its members' zones: it loads when the first of them is wanted
  const anyWanted = useSyncExternalStore(
    subscribe,
    () => wanted === null || batch.zones.some((z) => wanted!.has(z)),
    () => false,
  )
  const tier = useMuseum((s) => s.tier)
  const material = useMemo(() => sourcedFinishMaterial(batch.finish, tier), [batch.finish, tier])
  if (!anyWanted) return null
  // batches are scenery (trees, rocks, pots in rows): LOD1 on Low (where it is whole), LOD0 from Medium up
  const url = copiesFile(batch.entry, tier)
  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <BatchMesh url={url} batch={batch} material={material} />
      </Suspense>
    </ErrorBoundary>
  )
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _y = new THREE.Vector3(0, 1, 0)

function BatchMesh({ url, batch, material }: { url: string; batch: Batch; material: THREE.Material | null }) {
  const model = useMergedModel(url)
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])
  const fits = useMemo(() => {
    const size = model.box.getSize(new THREE.Vector3())
    const c = model.box.getCenter(new THREE.Vector3())
    return batch.members.map((o) => {
      const h = o.height ?? sourcedHeight(batch.entry)
      const s = size.y > 1e-4 ? h / size.y : 1
      return { o, s, off: new THREE.Vector3(-c.x * s, -model.box.min.y * s, -c.z * s) }
    })
  }, [model, batch])
  useEffect(() => {
    for (const mesh of meshes.current) {
      if (!mesh) continue
      fits.forEach(({ o, s, off }, i) => {
        _q.setFromAxisAngle(_y, ((o.rotationDeg ?? 0) * Math.PI) / 180)
        _p.copy(off).applyQuaternion(_q).add(_s.set(o.position[0], o.position[1], o.position[2]))
        _m.compose(_p, _q, _s.setScalar(s))
        mesh.setMatrixAt(i, _m)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [fits])
  // seen from another room, only the copies in sight are drawn
  useLayoutEffect(() => {
    const offs = meshes.current.flatMap((m) => (m ? [clipCopies(m, fits.map(({ o }) => o.zone))] : []))
    return () => offs.forEach((off) => off())
  }, [fits, material])
  return (
    <>
      {model.parts.map((p, i) => (
        <instancedMesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m
          }}
          args={[p.geometry, material ?? p.material, fits.length]}
          castShadow
          receiveShadow
        />
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Preload and placement helpers                                       */
/* ------------------------------------------------------------------ */

/** Start fetching the entrance's sourced models (LOD1, and LOD0 above Low) during the entry screen. */
export function preloadEntranceSourced(objects: readonly SceneObjectConfig[], tier: QualityTier) {
  for (const o of objects) {
    if (o.kind !== 'sourced-model' || (o.zone !== 'entrance-court' && o.zone !== 'annex')) continue
    const e = sourcedOf(str(o, 'slug', ''))
    if (!e) continue
    preloadModel(e.lod1)
    if (tier !== 'low') preloadModel(e.url)
  }
}
