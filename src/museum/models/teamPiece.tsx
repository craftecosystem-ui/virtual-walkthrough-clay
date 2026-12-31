/**
 * The workshop team's pieces (config/objects.ts TEAM_PIECES): textured GLBs in public/models/team/
 * (scripts/import-team-models.mjs keeps every triangle and every texture byte).
 *
 *   TeamPiece         the 'team-piece' kind: a soft clay silhouette of the piece's size, seen only while
 *                     its GLB loads or if it fails
 *   PlaqueStand       the low slotted brass base a flat piece stands upright in (`props.stand: 'slot'`)
 *   TeamModelPreload  downloads every team GLB the content names, geometry and all textures, and uploads the textures to
 *                     the GPU (renderer.initTexture); only then does the piece take its silhouette's place. The door
 *                     opens when all of it will be done before anybody can walk to where a piece is seen
 *                     (modelDownload.ts), so none pops in before a visitor's eyes. A failed file is logged and its
 *                     piece keeps its silhouette
 *
 * GPU memory: a 4096² texture is ~85 MB on the GPU with its mipmaps; the sixteen pieces carry four of those,
 * about 608 MB of textures in all. On the Low tier (phones) each decoded image is resized to the tier's texture
 * size (config/quality.ts `textureSize`, 512 px: ~64 MB for all sixteen) before it is uploaded; the files stay
 * as shipped, and every other tier uploads them untouched.
 */
import { useLoader, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib'
import { create } from 'zustand'
import type { ZoneId } from '../config/layout'
import { SCENE_OBJECTS, TEAM_MODEL_DIR } from '../config/objects'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { useMuseum } from '../state/store'
import { ErrorBoundary } from '../utils/ErrorBoundary'
import { visitor } from '../state/visitor'
import { forgetMerged } from './GLTFModel'
import { usePrecompileProgress } from '../effects/precompileProgress'
import { drawnFrom } from '../navigation/zoneSets'
import { isHere, missingAt, modelFiles, startModelDownload, useModelDownload } from './modelDownload'
import { rbox, Builder, Parts, useBuilt } from './kit'
import { tinted, useModelMaterials } from './modelMaterials'
import { fp, geoKey, type ModelProps } from './types'

/** Is `url` one of the workshop team's GLBs? (They are downloaded ahead and shown once on the graphics card, whatever zone streams.) */
export const isTeamModel = (url: string | undefined): url is string => !!url && url.startsWith(TEAM_MODEL_DIR)

/* ------------------------------------------------------------------ */
/* The kind: a silhouette while loading                                */
/* ------------------------------------------------------------------ */

/** A flat piece's silhouette is a slab this thick, not its stand's depth. */
const FLAT = 0.025

export function TeamPiece({ config }: ModelProps) {
  const m = useModelMaterials()
  const h = config.height ?? 0.3
  const [w, d0] = fp(config, [h * 0.6, h * 0.6])
  const d = config.props?.stand === 'slot' ? FLAT : d0
  const parts = useBuilt(geoKey('team-piece', config), () => new Builder().add('mass', rbox(w * 0.9, h, d * 0.9, Math.min(0.02, d * 0.3)), { p: [0, h / 2, 0] }))
  return <Parts parts={parts} materials={{ mass: tinted(m.terracotta, '#a98a72', { roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }) }} castShadow={false} />
}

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

/** The Low tier uploads the team's textures at most at its texture size (px, long edge). */
export const lowTierMax = () => withDevOverrides(QUALITY_PRESETS.low).textureSize

export interface TeamModelsState {
  /** GLBs to load (from the content's scene objects). */
  total: number
  /** Loaded with their textures on the GPU. */
  done: number
  /** Failed to load (their pieces keep the silhouette). */
  failed: number
}

/** The pieces that are on the graphics card, or were given up on: only then does one take the place of its silhouette. */
const useReady = create<{ urls: ReadonlyMap<string, boolean> }>(() => ({ urls: new Map() }))
export const useTeamReady = (url: string | undefined) => useReady((s) => !!url && s.urls.has(url))
const teamModels = (): TeamModelsState => {
  const ok = [...useReady.getState().urls.values()]
  return { total: teamUrls().length, done: ok.filter(Boolean).length, failed: ok.filter((v) => !v).length }
}
// automation handle (like window.__museum): screenshot scripts wait on it
if (typeof window !== 'undefined') Object.assign(window, { __teamModels: teamModels, __missing: (x: number, z: number) => [...missingAt(x, z), ...teamMissing(x, z)] })

function teamUrls(): string[] {
  return [...new Set(SCENE_OBJECTS.map((o) => o.model).filter(isTeamModel))]
}

/** The pieces drawn from a place that do not stand there whole yet. */
function teamMissing(x: number, z: number): string[] {
  const zones = drawnFrom(x, z), { urls } = useReady.getState()
  return SCENE_OBJECTS.flatMap((o) => (isTeamModel(o.model) && zones.has(o.zone as ZoneId) && !urls.has(o.model) ? [o.model] : []))
}
export const teamHere = (x: number, z: number) => teamMissing(x, z).length === 0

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

/** Files looked at for the Low tier, and whether any texture of theirs was cut down. */
const capped = new Map<string, boolean>()

/**
 * Low tier only, once per file (decided by the tier it first loads on, so a desktop is never touched): each
 * texture's decoded image larger than the tier's texture size is redrawn at that size before it reaches the GPU, halving
 * step by step for a clean filter, and the full-size bitmap is released.
 */
function capForLowTier(url: string, scene: THREE.Object3D) {
  if (capped.has(url)) return
  capped.set(url, false)
  if (useMuseum.getState().tier !== 'low' || typeof document === 'undefined') return
  const max = lowTierMax()
  for (const t of texturesOf(scene)) {
    const img = t.image as (ImageBitmap | HTMLImageElement | HTMLCanvasElement) & { close?: () => void }
    const w0 = (img as HTMLImageElement).naturalWidth || img.width
    const h0 = (img as HTMLImageElement).naturalHeight || img.height
    if (!w0 || !h0 || Math.max(w0, h0) <= max) continue
    let src: CanvasImageSource = img
    let w = w0
    let h = h0
    while (Math.max(w, h) > max) {
      const k = Math.max(0.5, max / Math.max(w, h))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w * k))
      c.height = Math.max(1, Math.round(h * k))
      const g = c.getContext('2d')
      if (!g) return
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.drawImage(src, 0, 0, c.width, c.height)
      src = c
      w = c.width
      h = c.height
    }
    img.close?.()
    capped.set(url, true)
    t.image = src
    t.needsUpdate = true
  }
}

/** drei's useGLTF uses three-stdlib's GLTFLoader with the meshopt decoder: the same loader, so the same cache entry. */
const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(typeof MeshoptDecoder === 'function' ? MeshoptDecoder() : MeshoptDecoder)
}

function Warm({ url }: { url: string }) {
  const gl = useThree((s) => s.gl)
  const gltf = useLoader(GLTFLoader, url, withMeshopt)
  // during render, before any frame can upload a texture (the frame loop waits for Precompile, which waits for us)
  useMemo(() => capForLowTier(url, gltf.scene), [url, gltf])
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

/**
 * Mount once in the scene (MuseumScene, before the scene objects). Every file is downloaded from the first moment on, what
 * is seen first at the head (modelDownload.ts); once the first room's own files are here (effects/Precompile.tsx) the
 * team's pieces are read out of the browser's cache and put on the graphics card, one after the other in that order.
 * On any level but Low, a texture that was cut down for Low earlier in the visit is let go first, so the piece is
 * read again (from the browser's cache) with its own full-size textures, in the room and in the 3D viewer.
 */
export function TeamModelPreload() {
  const gl = useThree((s) => s.gl)
  const tier = useMuseum((s) => s.tier)
  const mayBegin = usePrecompileProgress((s) => s.roomHere)
  const urls = useMemo(() => modelFiles('low', visitor).map((f) => f.url), [])
  useMemo(() => {
    if (tier === 'low') return
    for (const url of capped.keys()) {
      if (!capped.get(url)) continue
      capped.delete(url)
      useLoader.clear(GLTFLoader, url)
      forgetMerged(url)
    }
  }, [tier])
  // a new picture (another level) has nothing on its graphics card yet
  const [on, setOn] = useState<THREE.WebGLRenderer | null>(null)
  useLayoutEffect(() => {
    useReady.setState({ urls: new Map() })
    setOn(gl)
  }, [gl])
  useEffect(() => startModelDownload(useMuseum.getState().tier, visitor), [])
  const ready = useReady((s) => s.urls)
  const next = useModelDownload(() => urls.find((u) => !ready.has(u) && isHere(u)))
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
