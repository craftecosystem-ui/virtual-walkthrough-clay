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
import { drawnFrom, drawnZones } from '../navigation/zoneSets'
import { visitor } from '../state/visitor'
import { ZONES, ZONE_VISIBILITY, zoneAt, type ZoneId } from '../config/layout'
import { useMuseum } from '../state/store'
import { injectAtmosphereTree, installAtmosphere } from '../lighting/atmosphere/inject'
import { isWebGPU } from '../utils/renderer'
import { projectionTargets } from '../media/projection/projectionTarget'
import { requestShadowRefresh } from '../lighting/SkyAndSun'
import { far } from '../utils/far'
import { useModelDownload } from '../models/modelDownload'
import { Patience } from '../utils/patience'
import { usePrecompileProgress } from './precompileProgress'
import { allReady, awaitedRooms, isRoomReady, nothingReady, portionDone, roomsReady, stillComing } from './roomReady'
import { portions } from './portions'
import { holdBack } from './holdBack'
import { compileForFrames, smoothMirror, throughComposer } from './compileFor'
import { caughtUp } from './caughtUp'
import { drawAlone, dropSpares, isDrawable, smallTarget, type Drawable } from './firstDraw'
import { breathing } from '../utils/breath'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Between the background warm-up's slices at most: frames keep drawing in between. */
const BACKGROUND_PAUSE_MS = 200
/** So long nothing at all may stand still, no byte, no part of the scene, no program, no portion: then the picture comes without what never answers. */
const GIVE_UP_MS = 90000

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

/** At most so much goes to the graphics chip for the first time in one piece, of shapes and pictures … */
const PORTION_BYTES = 16e6
/** … and of programs not used before, once for each: with nobody walking about, and between the pictures of a visit. */
const NEW_AT_ONCE = 3
/** Things whose programs have been used before. */
const KNOWN_AT_ONCE = 24

/** What has been through its first draw in this scene, and with which programs (`drawKey`). */
interface Done {
  things: WeakSet<THREE.Object3D>
  keys: Set<string>
  /** Shapes and pictures counted for a portion: the next thing that shares them brings nothing new. */
  parts: WeakSet<object>
  /** Drawn, but not yet with the four samples of the pool's mirror: what the first view held, left for later so that nobody waits for it at the door. */
  owed: Drawable[]
}

/** The pictures of a thing that are not on the graphics chip yet. */
function newPictures(o: Drawable, gl: THREE.WebGLRenderer, done: Done): THREE.Texture[] {
  const out: THREE.Texture[] = []
  for (const m of Array.isArray(o.material) ? o.material : [o.material])
    for (const t of m ? Object.values(m) : []) {
      if (!(t instanceof THREE.Texture) || done.parts.has(t)) continue
      done.parts.add(t)
      const image = t.image as { width?: number; complete?: boolean } | null
      if (t.version > 0 && image?.width && image.complete !== false && !t.isRenderTargetTexture && !(t as THREE.VideoTexture).isVideoTexture && (gl.properties.get(t) as { __webglInit?: boolean }).__webglInit === undefined) out.push(t)
    }
  return out
}
function pictureBytes(t: THREE.Texture): number {
  const levels = (t.mipmaps ?? []) as { data?: { byteLength?: number } }[], data = levels.reduce((n, l) => n + (l.data?.byteLength ?? 0), 0)
  const { width = 1, height = 1 } = t.image as { width?: number; height?: number }
  return data || width * height * 5.4
}
function shapeBytes(o: Drawable, done: Done): number {
  const g = o.geometry as THREE.BufferGeometry | undefined
  let n = 0
  for (const a of g ? [...Object.values(g.attributes), g.index] : []) {
    const array = a && ((a as THREE.BufferAttribute).array ?? (a as THREE.InterleavedBufferAttribute).data?.array)
    if (!array || done.parts.has(array)) continue
    done.parts.add(array)
    n += array.byteLength
  }
  return n
}

/**
 * The first draw of everything shown for `zone`, out of sight and in portions: its pictures, then one thing for each distinct draw (on D3D and Metal the driver finishes a program on its first real draw, up to a
 * second each), these also into the shadow maps, then all the rest. The next portion follows when the graphics chip has done the last: no piece of work is ever long, whatever a room holds. In one go it froze
 * the page for minutes behind the loading screen, and on a Mac Chrome took the graphics away.
 * `rest`: so many times as long the frames of the visit have the chip for themselves in between; nobody rests while somebody waits. It ends early, false, when the scene is `gone` or `stop` says so between two portions; what is done stays done.
 * `mirror`: also with the four samples a pixel of the pool's mirror, where programs are finished anew.
 */
async function drawInPortions(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: () => THREE.Camera,
  composer: boolean,
  zone: View,
  done: Done,
  gone: () => boolean,
  stop: () => boolean,
  { rest = 0, mirror = false, count }: { rest?: number; mirror?: boolean; count?: (done: number, total: number) => void } = {},
): Promise<boolean> {
  const all: Drawable[] = []
  withZonesVisible(zone, () => scene.traverseVisible((o) => void (isDrawable(o) && !done.things.has(o) && all.push(o))))
  const firsts: { o: Drawable; key: string }[] = [], others: Drawable[] = [], here = new Set<string>()
  for (const o of all) {
    const key = drawKey(o, gl)
    if (done.keys.has(key) || here.has(key)) others.push(o)
    else {
      here.add(key)
      firsts.push({ o, key })
    }
  }
  const target = smallTarget(composer), four = mirror ? smallTarget(composer, 4) : null
  // a level without shadows has nothing to draw them into
  const { enabled: shadows } = gl.shadowMap
  let n = 0
  /** Hands over one piece and waits for it; whether to go on. */
  const piece = async (work: () => void) => {
    if (gone()) return false
    const t0 = performance.now()
    work()
    await caughtUp(gl)
    if (rest && !awaitedRooms().length) await sleep(Math.min(BACKGROUND_PAUSE_MS, rest * (performance.now() - t0)))
    return !gone()
  }
  const draw = async (things: Drawable[], fresh: boolean) => {
    const here = things.filter((o) => o.parent)
    for (const some of portions(here.flatMap((o) => newPictures(o, gl, done)), pictureBytes, PORTION_BYTES, 64)) if (!(await piece(() => some.forEach((t) => gl.initTexture(t))))) return false
    for (const some of portions(here, (o) => shapeBytes(o, done), PORTION_BYTES, KNOWN_AT_ONCE)) {
      const set = new Set<THREE.Object3D>(some)
      if (!(await piece(() => drawAlone(gl, scene, camera(), set, target)))) return false
      if (!fresh) continue
      if (shadows && some.some((o) => o.castShadow) && !(await piece(() => drawAlone(gl, scene, camera(), new Set(some.filter((o) => o.castShadow)), target, true)))) return false
      if (!four) done.owed.push(...some)
      else if (!(await piece(() => drawAlone(gl, scene, camera(), set, four)))) return false
    }
    for (const o of things) done.things.add(o)
    count?.((n += things.length), all.length)
    return true
  }
  try {
    while (four && done.owed.length) {
      if (stop()) return false
      const some = done.owed.splice(0, NEW_AT_ONCE)
      if (!(await piece(() => drawAlone(gl, scene, camera(), new Set(some), four)))) return false
    }
    for (let i = 0; i < firsts.length; ) {
      if (stop()) return false
      const some = firsts.slice(i, i + (rest && !awaitedRooms().length ? 1 : NEW_AT_ONCE))
      if (!(await draw(some.map((f) => f.o), true))) return false
      for (const f of some) done.keys.add(f.key)
      i += some.length
    }
    for (let i = 0; i < others.length; i += KNOWN_AT_ONCE) if (stop() || !(await draw(others.slice(i, i + KNOWN_AT_ONCE), false))) return false
    return true
  } finally {
    target?.dispose()
    four?.dispose()
  }
}

/** What comes into sight on the way somebody is going: to where they walk, else straight on. */
function ahead(): ZoneId[] {
  const { x, z, yaw, walkTarget: to } = visitor, far = to ? Math.hypot(to.x - x, to.z - z) : AHEAD_M
  const dx = to && far > 0.1 ? (to.x - x) / far : -Math.sin(yaw), dz = to && far > 0.1 ? (to.z - z) / far : -Math.cos(yaw)
  const out = new Set<ZoneId>()
  for (let d = 0; d <= Math.min(AHEAD_M, Math.max(far, 6)); d += 2) for (const q of drawnFrom(x + dx * d, z + dz * d)) out.add(q)
  return [...out]
}
const AHEAD_M = 40

/** All the rooms, those seen from this place first, then what is seen from there, and so on: the way a visitor goes. */
function inOrder(from: readonly ZoneId[]): ZoneId[] {
  const out = new Set<ZoneId>(from)
  for (const z of out) for (const next of ZONE_VISIBILITY[z] ?? []) out.add(next)
  for (const z of ZONES) out.add(z.id)
  return [...out]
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
      const first = here && [...new Set([...drawnZones(here, eye.x, eye.z), ...drawnFrom(visitor.x, visitor.z)])]
      const done: Done = { things: new WeakSet(), keys: new Set(), parts: new WeakSet(), owed: [] }
      try {
        const t0 = performance.now()
        await compile(first)
        // One small offscreen draw of each distinct program: the driver finishes each program on its first
        // real draw, so that cost lands here, not on the visitor's first frames.
        const t1 = performance.now()
        if (!cancelled && !isWebGPU()) {
          await drawInPortions(gl, scene, () => get().camera, composer, first, done, () => cancelled, () => cancelled, { count: (done, total) => usePrecompileProgress.setState({ done, total }) })
          // at last all of it once (quick now): anything the portions missed, and a full shadow map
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
      if (first) roomsReady(first)
      else allReady()
      setSceneCompiled(true)
      usePrecompileProgress.setState({ first: false })
      // 2. The rest of the museum, while the visit runs, a zone at a time (the one the visitor is in or nearest
      // first): compiled in parallel (KHR_parallel_shader_compile: off the main thread), then each program not drawn
      // yet first-drawn offscreen, one at a time between frames, so a room entered later is ready before the
      // visitor reaches it. (All the zones at once built ~80 programs in one main-thread burst.)
      if (here === null || isWebGPU()) return allReady()
      try {
        await sleep(BACKGROUND_PAUSE_MS)
        // generated pictures drawn into their own targets (the Kiln Film, in the theatre) live outside the scene:
        // compiled for their target, off the main thread, long before the visitor can reach them
        const films = [...projectionTargets]
        // the pool shows the forecourt and the court upside down: on a Mac its first picture stood still for twelve seconds
        const mirror = smoothMirror()
        while (!cancelled) {
          // what one walks towards has as much of the time as the frames of the visit, the rest a third of that
          const p = get().camera.position, at = zoneOf(p) ?? here, awaited = awaitedRooms(), soon = ahead()
          if (films.length && !awaited.length && soon.every(isRoomReady)) {
            await films.shift()!.compile(gl)
            continue
          }
          const next = [...awaited, ...soon, ...inOrder([at, ...seenFrom(p.x, p.z)])].find((z) => !isRoomReady(z))
          if (!next) break
          // somebody waits for another room: that one first
          const stop = () => cancelled || (awaitedRooms().length > 0 && !awaitedRooms().includes(next))
          await compile([next])
          if (cancelled) return
          portionDone(0, 0)
          if (!(await drawInPortions(gl, scene, () => get().camera, composer, [next], done, () => cancelled, stop, { rest: soon.includes(next) ? 1 : 3, mirror, count: portionDone }))) continue
          roomsReady([next])
          await sleep(awaitedRooms().length ? 0 : BACKGROUND_PAUSE_MS)
        }
        if (!cancelled) allReady()
      } catch (err) {
        console.warn('[museum] background shader warm-up stopped', err)
        if (!cancelled) allReady()
      } finally {
        dropSpares()
      }
    })()
    // A program or a painter that never answers would keep the screen "Applying graphics settings" up for ever; one that is only slow is waited for.
    const patience = new Patience(GIVE_UP_MS)
    let answered = 0
    const guard = window.setInterval(() => {
      const programs = (gl.info.programs ?? []).filter((p) => (p as unknown as { isReady?: () => boolean }).isReady?.()).length
      // whoever waits for a room goes on waiting while its programs still come
      if (programs !== answered) stillComing()
      answered = programs
      if (useMuseum.getState().sceneCompiled) return
      const { parts, done } = usePrecompileProgress.getState()
      if (!patience.over(false, useProgress.getState().loaded + far.pieces + useModelDownload.getState().bytes + parts + done + programs, 1000)) return
      console.warn('[museum] nothing has moved for a minute and a half while the museum was made ready; going on without the rest')
      allReady()
      setSceneCompiled(true)
      usePrecompileProgress.setState({ first: false })
    }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(guard)
      dropSpares()
    }
  }, [gl, scene, get])

  return null
}
