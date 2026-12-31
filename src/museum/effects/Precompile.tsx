/**
 * Compile the scene's shaders asynchronously (KHR_parallel_shader_compile via
 * renderer.compileAsync) before the first frame is drawn. Without this, ANGLE/D3D
 * compiles programs synchronously on first render and freezes the page for seconds.
 * Rendering (App frameloop) and the "Enter Exhibition" button wait only for the zones visible
 * from where the visitor stands; every other zone is compiled and first-drawn afterwards, in the
 * background, a few programs at a time between frames.
 *
 * Every animated or hidden material of the spectacle is mounted at startup (count 0, intensity 0,
 * reveal 0) so it is compiled here too, and the shared light engine (lighting/atmosphere/inject.ts)
 * is patched into every lit material first: the program count does not grow after Enter.
 */
import { useProgress } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'
import { withZonesVisible } from '../navigation/zoneCulling'
import { seenFrom } from '../navigation/sight'
import { drawnZones } from '../navigation/zoneSets'
import { ZONES, ZONE_VISIBILITY, zoneAt, type ZoneId } from '../config/layout'
import { useMuseum } from '../state/store'
import { injectAtmosphereTree, installAtmosphere } from '../lighting/atmosphere/inject'
import { isWebGPU } from '../utils/renderer'
import { projectionTargets } from '../media/projection/projectionTarget'
import { requestShadowRefresh } from '../lighting/SkyAndSun'
import { far } from '../utils/far'
import { Patience } from '../utils/patience'
import { usePrecompileProgress } from './precompileProgress'
import { allReady, nothingReady, roomsReady, wantedRoom, wantRoom } from './roomReady'
import { holdBack } from './holdBack'
import { compileForFrames, smoothMirror, throughComposer } from './compileFor'
import { caughtUp, drawAlone, isDrawable, smallTarget, type Drawable } from './firstDraw'
import { breathing } from '../utils/breath'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Between the background warm-up's slices at most: frames keep drawing in between. */
const BACKGROUND_PAUSE_MS = 200

/** What is shown for a compile or a warm-up draw: a zone's list, the given zones, or every zone (null). */
type View = ZoneId | readonly ZoneId[] | null

/** The zone the camera stands in (null when outside every zone: then everything is compiled up front). */
function zoneOf(p: THREE.Vector3): ZoneId | null {
  return zoneAt(p.x, p.z)?.id ?? null
}

/**
 * Draw the whole scene once where the real frames will go: the composer's half-float buffer when
 * post-processing is on (a small stand-in of the same format), else the canvas itself (still
 * behind the loading screen) — so the programs used are exactly the ones the visit will use.
 */
function warmDraw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, composer: boolean, zone: View) {
  const rt = composer ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }) : null
  const prev = gl.getRenderTarget()
  // look at everything: no frustum culling for this one draw
  const culled: THREE.Object3D[] = []
  scene.traverse((o) => {
    if (o.frustumCulled) {
      o.frustumCulled = false
      culled.push(o)
    }
  })
  try {
    gl.setRenderTarget(rt)
    // the shadow maps are redrawn on demand only: draw them now too, so every caster's depth
    // program is built here rather than on the first sun move or tier change
    gl.shadowMap.needsUpdate = true
    withZonesVisible(zone, () => gl.render(scene, camera))
  } finally {
    gl.setRenderTarget(prev)
    for (const o of culled) o.frustumCulled = true
    rt?.dispose()
  }
  requestShadowRefresh()
}

/**
 * What decides a draw's programs: the program each material compiled to (hundreds of materials share
 * a few programs: keying by material drew each of them, minutes on a laptop GPU), a shadow caster's
 * depth variant (alpha test, alpha and displacement maps, side), the object's type and shadow flags,
 * and the geometry's vertex layout (ANGLE on D3D builds a shader variant per input layout on first draw).
 */
function drawKey(o: Drawable, gl: THREE.WebGLRenderer): string {
  const g = o.geometry as THREE.BufferGeometry | undefined
  const attrs = g
    ? Object.entries(g.attributes)
        .map(([n, a]) => {
          const arr = (a as THREE.BufferAttribute).array ?? (a as THREE.InterleavedBufferAttribute).data?.array
          return `${n}${a.itemSize}${arr?.constructor.name ?? ''}${a.normalized ? 'n' : ''}${(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? 'i' : ''}`
        })
        .sort()
        .join(',') + (g.morphAttributes.position ? 'M' : '') + (g.index ? (g.index.array.constructor.name === 'Uint32Array' ? 'I32' : 'I') : '')
    : ''
  const mats = (Array.isArray(o.material) ? o.material : [o.material])
    .map((m) => {
      if (!m) return ''
      const program = (gl.properties.get(m) as { currentProgram?: { id: number } }).currentProgram
      const s = m as THREE.MeshStandardMaterial
      const depth = o.castShadow ? `d${m.alphaTest > 0 ? 1 : 0}${s.alphaMap ? 1 : 0}${s.displacementMap ? 1 : 0}${m.side}` : ''
      return (program ? `p${program.id}` : m.uuid) + depth
    })
    .join('+')
  const inst = (o as THREE.InstancedMesh).isInstancedMesh ? `inst${(o as THREE.InstancedMesh).instanceColor ? 'C' : ''}` : ''
  return `${o.type}|${inst}|${(o as THREE.SkinnedMesh).isSkinnedMesh ? 'skin' : ''}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${mats}|${attrs}`
}

/**
 * The first draw, in slices: one draw per distinct program set (material × vertex layout ×
 * object type), a few per task, yielding in between. On D3D the driver finishes each shader on
 * its first real draw (about a second each on a laptop GPU); in one go that froze the page for
 * minutes behind the loading screen. Sliced, the page stays live and the cost is the same.
 */
/** One drawable for each distinct draw shown for `zone` (null: every zone) that `seen` does not hold yet. */
function representatives(gl: THREE.WebGLRenderer, scene: THREE.Scene, zone: View, seen: Set<string>): Drawable[] {
  const reps: Drawable[] = []
  withZonesVisible(zone, () =>
    scene.traverseVisible((o) => {
      if (!isDrawable(o)) return
      const k = drawKey(o, gl)
      if (seen.has(k)) return
      seen.add(k)
      reps.push(o)
    }),
  )
  return reps
}

/** Everything drawn for a zone but these: what the first real frame would otherwise put on the graphics chip all at once. */
function others(scene: THREE.Scene, zone: View, than: readonly Drawable[]): Drawable[] {
  const not = new Set<THREE.Object3D>(than), out: Drawable[] = []
  withZonesVisible(zone, () => scene.traverseVisible((o) => void (isDrawable(o) && !not.has(o) && out.push(o))))
  return out
}

/**
 * `perSlice` drawables a task, the next when the graphics chip has done them: three at once behind the loading screen; one at a
 * time, well apart (`rest`), once the visit is drawing frames in between. `onSlice` reports the drawables done.
 */
async function warmDrawSliced(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  composer: boolean,
  reps: Drawable[],
  cancelled: () => boolean,
  { perSlice = 3, rest = false, samples = 0, onSlice }: { perSlice?: number; rest?: boolean; samples?: number; onSlice?: (done: number) => void } = {},
) {
  const rt = smallTarget(composer, samples)
  try {
    for (let i = 0, step = perSlice; i < reps.length; i += step) {
      if (cancelled()) return
      // somebody waits behind the veil: no frame needs the time, so three at once and without a rest
      const waitedFor = rest && !!wantedRoom()
      step = waitedFor ? 3 : perSlice
      const batch = new Set<THREE.Object3D>(reps.slice(i, i + step).filter((o) => o.parent))
      if (!batch.size) continue
      const t0 = performance.now()
      drawAlone(gl, scene, camera, batch, rt)
      await caughtUp(gl)
      onSlice?.(Math.min(reps.length, i + step))
      // once the visit is on: the frames have three quarters of the time
      if (rest && !waitedFor) await sleep(Math.min(BACKGROUND_PAUSE_MS, 3 * (performance.now() - t0)))
    }
  } finally {
    rt?.dispose()
  }
}

/* ------------------------------------------------------------------ */
/* Late arrivals: compiled before their first draw                     */
/* ------------------------------------------------------------------ */

/**
 * Objects mounted after the first view is ready (a spectacle moment that mounts when it starts, a room's sun shaft
 * and motes, its strata wall): a material with no program yet was compiled on its first draw, synchronously, the
 * frame stopped for seconds (9 s on entering the theatre). Each such object is held off the frame on a spare layer
 * while its programs compile in parallel (KHR_parallel_shader_compile), the shared light engine patched in first,
 * then let back in.
 */
const arrivals: THREE.Object3D[] = []
let watchArrivals = false
const PATCHED = Symbol.for('museum.lateCompile')
const proto = THREE.Object3D.prototype as THREE.Object3D & { [PATCHED]?: boolean }
if (!proto[PATCHED]) {
  proto[PATCHED] = true
  const baseAdd = proto.add
  proto.add = function (this: THREE.Object3D, ...objects: THREE.Object3D[]) {
    const r = baseAdd.apply(this, objects)
    if (watchArrivals) for (const o of objects) if (o !== this) arrivals.push(o)
    return r
  } as typeof baseAdd
}

const inScene = (o: THREE.Object3D, scene: THREE.Scene) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === scene) return true
  return false
}

/** Mount once in the scene, beside <Precompile>. */
export function LateCompile() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const get = useThree((s) => s.get)
  const compiled = useMuseum((s) => s.sceneCompiled)
  useEffect(() => {
    watchArrivals = compiled && !isWebGPU()
    if (!watchArrivals) arrivals.length = 0
    return () => {
      watchArrivals = false
      arrivals.length = 0
    }
  }, [compiled])
  useFrame(() => {
    if (!arrivals.length) return
    for (const root of arrivals.splice(0)) {
      if (!inScene(root, scene)) continue
      const held: THREE.Object3D[] = []
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material
        if (!m) return
        const mats = Array.isArray(m) ? m : [m]
        if (mats.every((x) => !x || (gl.properties.get(x) as { currentProgram?: unknown }).currentProgram !== undefined)) return
        held.push(o)
      })
      if (!held.length) continue
      const back = holdBack(held)
      // it cast no shadow either while it was held
      const release = () => {
        back()
        // its shape goes to the graphics chip now, not in the first frame of a room it came to while one was elsewhere
        const target = smallTarget(throughComposer())
        drawAlone(gl, scene, get().camera, new Set(held), target)
        target?.dispose()
        requestShadowRefresh()
      }
      try {
        injectAtmosphereTree(root, gl)
        compileForFrames(gl, root, get().camera, scene).then(release, release)
      } catch {
        release()
      }
    }
  })
  return null
}

export function Precompile() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  // Camera read at compile time, not a dependency: <XR> swaps the camera on session start/end,
  // which must not reset sceneCompiled (frameloop 'never' would blank the headset).
  const get = useThree((s) => s.get)

  useEffect(() => installAtmosphere(gl), [gl])

  useEffect(() => {
    const { setSceneCompiled } = useMuseum.getState()
    setSceneCompiled(false)
    nothingReady()
    wantRoom(null)
    let cancelled = false
    const start = performance.now()
    ;(async () => {
      // Wait for the first room's loaders (artwork images, models) to go idle: for four looks on end, as a file that asks for
      // the next one leaves a gap between the two. When nothing has come for 20 s the programs are
      // begun on whatever is here; the door goes on waiting.
      let enough = () => {}
      const silence = new Promise<void>((ok) => { enough = ok })
      const idle = (async () => {
        const patience = new Patience(20000)
        for (let looks = 0; !cancelled; ) {
          // the walls' lettering changes its programs when it comes
          // and not before every part of the scene is up: a light that came later would have every program built again
          const { mounted, parts } = usePrecompileProgress.getState()
          looks = !mounted || useProgress.getState().active || breathing() ? 0 : looks + 1
          if (looks > 3 && performance.now() - start > 900) return usePrecompileProgress.setState({ roomHere: true })
          if (patience.over(false, useProgress.getState().loaded + far.pieces + parts, 150) && mounted) enough()
          await sleep(150)
        }
      })()
      await Promise.race([idle, silence])
      if (cancelled) return
      await sleep(300) // let Suspense commits and canvas typography settle
      // Every lit material mounted now joins the shared light engine before it compiles (SPECTACLE §3);
      // later ones are caught by the hook installed below.
      injectAtmosphereTree(scene, gl)
      const composer = throughComposer()
      // walks the visible objects at once, before its promise
      const compile = (zone: View) => withZonesVisible(zone, () => compileForFrames(gl, scene, get().camera))
      // 1. What the visitor sees first, behind the loading screen: the zones visible from where they stand
      // (the forecourt on arrival, the room they are in after a tier change). Compiling and first-drawing the
      // whole museum here kept a laptop GPU behind "Applying graphics settings…" for minutes.
      const eye = get().camera.position
      const here = zoneOf(eye)
      const first = here && [...drawnZones(here, eye.x, eye.z)]
      const seen = new Set<string>()
      let mirrored: Drawable[] = []
      try {
        const t0 = performance.now()
        await compile(first)
        // One small offscreen draw of each distinct program: the driver finishes each program on its first
        // real draw, so that cost lands here, not on the visitor's first frames.
        const t1 = performance.now()
        if (!cancelled && !isWebGPU()) {
          const reps = representatives(gl, scene, first, seen)
          mirrored = reps
          usePrecompileProgress.setState({ done: 0, total: reps.length })
          await warmDrawSliced(gl, scene, get().camera, composer, reps, () => cancelled, { onSlice: (done) => usePrecompileProgress.setState({ done }) })
          // then all the rest that is seen, and at last the view's zones once (quick now): anything the slices missed, and a full shadow map
          await warmDrawSliced(gl, scene, get().camera, composer, others(scene, first, reps), () => cancelled, { perSlice: 24 })
          if (!cancelled) {
            warmDraw(gl, scene, get().camera, composer, first)
            await caughtUp(gl)
          }
        }
        if (process.env.NODE_ENV !== 'production')
          console.info(
            `[museum] ${here ?? 'every zone'}: ${gl.info.programs?.length ?? '?'} programs, compile ${((t1 - t0) / 1000).toFixed(1)} s, first draw ${((performance.now() - t1) / 1000).toFixed(1)} s`,
          )
      } catch (err) {
        console.warn('[museum] async shader compile failed; falling back to on-demand compile', err)
      }
      if (cancelled) return
      if (first) roomsReady([here])
      else allReady()
      setSceneCompiled(true)
      usePrecompileProgress.setState({ first: false })
      // 2. The rest of the museum, while the visit runs, a zone at a time (the one the visitor is in or nearest
      // first): compiled in parallel (KHR_parallel_shader_compile: off the main thread), then each program not drawn
      // yet first-drawn offscreen, one at a time between frames, so a room entered later is ready before the
      // visitor reaches it. (All the zones at once built ~80 programs in one main-thread burst.)
      if (here === null || isWebGPU()) return allReady()
      try {
        for (let k = 0; k < 15 && !wantedRoom(); k++) await sleep(100)
        // generated pictures drawn into their own targets (the Kiln Film, in the theatre) live outside the scene:
        // compiled for their target, off the main thread, long before the visitor can reach them
        const films = async () => {
          for (const pt of projectionTargets) {
            if (cancelled || wantedRoom()) return false
            await pt.compile(gl)
          }
          return true
        }
        let filmsDone = await films()
        // the pool shows the forecourt and the court upside down: on a Mac its first picture stood still for twelve seconds
        const forMirror = (things: Drawable[]) => (smoothMirror() ? warmDrawSliced(gl, scene, get().camera, composer, things, () => cancelled, { perSlice: 1, rest: true, samples: 4 }) : undefined)
        const done = new Set<ZoneId>([here])
        while (!cancelled) {
          const p = get().camera.position, wanted = wantedRoom()
          if (!wanted && !filmsDone) filmsDone = await films()
          const at = wanted ?? zoneOf(p) ?? here
          const next = [...(wanted ? [wanted] : []), ...(ZONE_VISIBILITY[at] ?? []), ...seenFrom(p.x, p.z), ...ZONES.map((z) => z.id)].find((z) => !done.has(z))
          if (!next) break
          done.add(next)
          await compile(next)
          if (cancelled) return
          const reps = representatives(gl, scene, next, seen)
          const count = (n: number) => wantedRoom() === next && usePrecompileProgress.setState({ done: n, total: reps.length })
          await warmDrawSliced(gl, scene, get().camera, composer, reps, () => cancelled, { perSlice: 1, rest: true, onSlice: count })
          // whoever waits for this room gets it whole: its shapes and pictures too are on the chip before its first picture
          if (wantedRoom() === next) await warmDrawSliced(gl, scene, get().camera, composer, others(scene, next, reps), () => cancelled, { perSlice: 24 })
          await forMirror(reps)
          if (done.size === 2) await forMirror(mirrored)
          if (cancelled) return
          roomsReady([next])
          await sleep(BACKGROUND_PAUSE_MS)
        }
        if (!cancelled) allReady()
      } catch (err) {
        console.warn('[museum] background shader warm-up stopped', err)
        if (!cancelled) allReady()
      }
    })()
    return () => {
      cancelled = true
    }
  }, [gl, scene, get])

  return null
}
