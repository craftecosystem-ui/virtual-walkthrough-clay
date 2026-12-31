/**
 * The workshop team's pieces (config/objects.ts TEAM_PIECES): textured GLBs in public/models/team/
 * (scripts/import-team-models.mjs keeps every triangle and every texture byte).
 *
 *   TeamPiece         the 'team-piece' kind: draws nothing itself; until its GLB is here the stand is empty
 *   PlaqueStand       the low slotted brass base a flat piece stands upright in (`props.stand: 'slot'`)
 *   TeamModelPreload  downloads every team GLB the content names, geometry and all textures, and uploads the textures to
 *                     the GPU (renderer.initTexture); only then does the piece stand there. The door
 *                     opens when all of it will be done before anybody can walk to where a piece is seen
 *                     (modelDownload.ts), so none pops in before a visitor's eyes. A failed file is logged and its
 *                     stand stays empty
 *
 * GPU memory: a 4096² texture is ~85 MB on the GPU with its mipmaps; the sixteen pieces carry four of those,
 * about 608 MB of textures in all. On the Low tier (phones) each piece has a file of its own whose pictures are at most the
 * tier's texture size (config/quality.ts `textureSize`, 512 px: ~64 MB for all sixteen): models/teamFile.ts names it.
 */
import { useLoader, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib'
import { create } from 'zustand'
import { zoneAt, type ZoneId } from '../config/layout'
import { SCENE_OBJECTS } from '../config/objects'
import { useMuseum } from '../state/store'
import { ErrorBoundary } from '../utils/ErrorBoundary'
import { visitor } from '../state/visitor'
import { usePrecompileProgress } from '../effects/precompileProgress'
import { drawnFrom } from '../navigation/zoneSets'
import { useComingWorks } from './coming'
import { awaitedAt, isHere, isLate, missingAt, modelFiles, startModelDownload, useModelDownload } from './modelDownload'
import { isTeamModel, teamFile, teamFiles } from './teamFile'
import { rbox, Builder, Parts, useBuilt } from './kit'
import { useModelMaterials } from './modelMaterials'
import { fp, geoKey, type ModelProps } from './types'

/** The 'team-piece' kind has no shape of its own: until its GLB is here its stand is empty (coming.ts). */
export const TeamPiece = () => null

/* ------------------------------------------------------------------ */
/* The slotted stand                                                   */
/* ------------------------------------------------------------------ */

/** The base: as wide as the piece plus a lip each side, STAND.depth deep, its top STAND.height over the podium. */
export const STAND = { lip: 0.015, depth: 0.07, height: 0.012 }

/**
 * A low brass base with a slot: the flat piece (a tile, a plaque, a bowl on its rim) stands upright in it, its
 * foot hidden by the base's lips, the way a museum shows a plate or a tile on a plinth.
 */
export function PlaqueStand({ config }: ModelProps) {
  const m = useModelMaterials()
  const w = fp(config, [0.2, STAND.depth])[0] + 2 * STAND.lip
  const parts = useBuilt(geoKey('plaque-stand', config), () => {
    const b = new Builder()
    const slot = 0.026
    const side = (STAND.depth - slot) / 2
    // two lips either side of the slot, and a thin floor under it
    for (const s of [-1, 1]) b.add('brass', rbox(w, STAND.height, side, 0.003), { p: [0, STAND.height / 2, s * (slot / 2 + side / 2)] })
    b.add('brass', rbox(w, 0.003, slot + 0.002, 0.001), { p: [0, 0.0015, 0] })
    return b
  })
  return <Parts parts={parts} materials={{ brass: m.brass }} />
}

/* ------------------------------------------------------------------ */
/* Preloading                                                          */
/* ------------------------------------------------------------------ */

export interface TeamModelsState {
  /** GLBs to load (from the content's scene objects). */
  total: number
  /** Loaded with their textures on the GPU. */
  done: number
  /** Failed to load (their stands stay empty). */
  failed: number
}

/** The pieces that are on the graphics card, or were given up on: only then is one drawn. */
const useReady = create<{ urls: ReadonlyMap<string, boolean> }>(() => ({ urls: new Map() }))
/** The file to draw of a piece: the level's own once it is ready, until then the other level's if that one is (after a change of level), or none. Outside the museum (the 3D viewer) always the level's own. */
export function useTeamShown(url: string | undefined, inScene: boolean): string | undefined {
  const tier = useMuseum((s) => s.tier)
  return useReady(({ urls }) => {
    if (!isTeamModel(url)) return undefined
    const files = teamFiles(url, tier)
    return inScene ? (files.find((f) => urls.get(f)) ?? files.find((f) => urls.has(f))) : files[0]
  })
}
const teamModels = (): TeamModelsState => {
  const { urls } = useReady.getState(), all = teamUrls(), ok = all.filter((u) => urls.has(u)).map((u) => urls.get(u))
  return { total: all.length, done: ok.filter(Boolean).length, failed: ok.filter((v) => !v).length }
}
// automation handle (like window.__museum): screenshot scripts wait on it
if (typeof window !== 'undefined') Object.assign(window, { __teamModels: teamModels, __missing: (x: number, z: number) => [...missingAt(x, z), ...teamMissing(x, z)] })

/** The files of the pieces on the level chosen now. */
function teamUrls(tier = useMuseum.getState().tier): string[] {
  return [...new Set(SCENE_OBJECTS.map((o) => o.model).filter(isTeamModel).map((u) => teamFile(u, tier)))]
}

/** The pieces drawn from a place, or only those of its own room, that do not stand there whole yet. */
function teamMissing(x: number, z: number, own = false): string[] {
  const room = own ? zoneAt(x, z)?.id : undefined, zones: ReadonlySet<ZoneId> = room ? new Set([room]) : drawnFrom(x, z), { urls } = useReady.getState(), { tier } = useMuseum.getState()
  return SCENE_OBJECTS.flatMap((o) => (isTeamModel(o.model) && zones.has(o.zone as ZoneId) && !urls.has(teamFile(o.model, tier)) ? [teamFile(o.model, tier)] : []))
}

/** The works of the room of a place that do not stand there yet, but for a large one that nobody waits for. */
function notStanding(x: number, z: number): number {
  const room = zoneAt(x, z)?.id, { tier } = useMuseum.getState()
  if (!room) return 0
  const late = new Set(SCENE_OBJECTS.flatMap((o) => (isTeamModel(o.model) && isLate(teamFile(o.model, tier)) ? [o.id] : [])))
  return [...useComingWorks.getState().works].filter(([id, zone]) => zone === room && !late.has(id)).length
}

/** What the veil of a jump still waits for: how many works of that room, and bytes. A piece that has come and is not on the graphics card yet counts a little. */
export function stillToCome(x: number, z: number): { works: number; bytes: number } {
  const files = awaitedAt(x, z), cards = teamMissing(x, z, true).filter(isHere)
  // the plain and the fine file of a work are one work
  return { works: notStanding(x, z) || new Set([...files.map((f) => f.url), ...cards].map((u) => u.replace('.lod1.', '.'))).size, bytes: files.reduce((n, f) => n + f.left, 0) + cards.length * 1e5 }
}

/** The pieces that have come and are not on the graphics card yet: a slow computer needs its time for them. */
export const teamWaiting = () => teamUrls().filter((u) => isHere(u) && !useReady.getState().urls.has(u)).length
export const teamDone = () => useReady.getState().urls.size

const finish = (url: string, ok: boolean) => useReady.setState((s) => (s.urls.has(url) ? s : { urls: new Map(s.urls).set(url, ok) }))

/** The textures of a loaded GLB's materials (each once). */
function texturesOf(scene: THREE.Object3D): THREE.Texture[] {
  const out = new Set<THREE.Texture>()
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) out.add(v)
    }
  })
  return [...out]
}

/** drei's useGLTF uses three-stdlib's GLTFLoader with the meshopt decoder: the same loader, so the same cache entry. */
const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(typeof MeshoptDecoder === 'function' ? MeshoptDecoder() : MeshoptDecoder)
}

function Warm({ url }: { url: string }) {
  const gl = useThree((s) => s.gl)
  const gltf = useLoader(GLTFLoader, url, withMeshopt)
  // one picture a frame: all at once, a 4096 px one among them, would hold the frame
  useEffect(() => {
    const left = texturesOf(gltf.scene)
    let id = requestAnimationFrame(function next() {
      const t = left.shift()
      if (!t) return finish(url, true)
      gl.initTexture(t)
      id = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(id)
  }, [gl, gltf, url])
  return null
}

/** Whether the files fetched ahead are those of the Low level; nobody knows yet: null. */
let fetchedLow: boolean | null = null

/**
 * Mount once in the scene (MuseumScene, before the scene objects). Every file is downloaded from the first moment on, what
 * is seen first at the head (modelDownload.ts); once the first room's own files are here (effects/Precompile.tsx) the
 * team's pieces are read out of the browser's cache and put on the graphics card, one after the other in that order.
 * After a change to or from Low the pieces have other files, which nobody has fetched ahead: they are read one after the other.
 * Up from Low the small ones stand there meanwhile (`useTeamShown`).
 */
export function TeamModelPreload() {
  const gl = useThree((s) => s.gl)
  const tier = useMuseum((s) => s.tier)
  const mayBegin = usePrecompileProgress((s) => s.roomHere)
  const urls = useMemo(() => modelFiles(tier, visitor, SCENE_OBJECTS, false).map((f) => f.url), [tier])
  // a new picture (another level) has nothing on its graphics card yet
  const [on, setOn] = useState<THREE.WebGLRenderer | null>(null)
  useLayoutEffect(() => {
    useReady.setState({ urls: new Map() })
    setOn(gl)
  }, [gl])
  useEffect(() => {
    const now = useMuseum.getState().tier
    // the canvas, and this with it, is made anew when the level changes; what is fetched ahead stays what it was
    fetchedLow ??= now === 'low'
    startModelDownload(now, visitor)
  }, [])
  const ready = useReady((s) => s.urls)
  const next = useModelDownload(() => {
    const left = urls.filter((u) => !ready.has(u)), changed = fetchedLow !== null && fetchedLow !== (tier === 'low')
    if (!changed) return left.find(isHere)
    // up from Low: the small ones, which are here, stand in until the large ones have come
    return (tier !== 'low' && left.map((u) => teamFiles(u, tier)[1]).find((u) => isHere(u) && !ready.has(u))) || left[0]
  })
  if (!mayBegin || on !== gl || !next) return null
  return (
    <ErrorBoundary
      key={next}
      fallback={null}
      onError={(e) => {
        console.warn(`[museum] a workshop piece failed to load: ${next}`, e.message)
        finish(next, false)
      }}
    >
      <Suspense fallback={null}>
        <Warm url={next} />
      </Suspense>
    </ErrorBoundary>
  )
}
