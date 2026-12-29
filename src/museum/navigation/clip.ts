/**
 * Of the other rooms the visitor's own picture draws only what the walls leave in sight (openView.ts). Each room group, each
 * batch and each planted or repeated model is asked for its own box just before the picture is drawn, and shown again right
 * after: mirrors, light probes, the shadow maps and the shader warm-up, which look from elsewhere, still find whole rooms.
 * The room one stands in stays whole, and where a box cannot be trusted its owner is drawn.
 */
import * as THREE from 'three'
import type { ZoneId } from '../config/layout'
import { heldBack } from '../effects/holdBack'
import { BLOCKERS } from './blockers'
import { viewFrom, type Box } from './openView'

/** For measuring: the lists of the rooms alone, whole rooms by sight, or by sight and clipped; and what is held back now. */
export const culling: { mode: 'lists' | 'rooms' | 'clipped'; hidden: THREE.Object3D[] } = { mode: 'clipped', hidden: [] }

/** Room for what moves, sways or is still being measured (m). */
const PAD = 0.25
const EVERY_MS = 1500

/* ------------------------------------------------------------------ */
/* Boxes                                                               */
/* ------------------------------------------------------------------ */

interface Extent { box: THREE.Box3; at: number; sure: boolean }
/** In the order they were measured, the oldest first. */
const extents = new Map<THREE.Object3D, Extent>()
const measured = new THREE.Box3()

/** What a group fills, measured now and then, as models come in late; it only grows, so that what moves keeps its room. */
function extentOf(g: THREE.Object3D, now: number): Extent {
  const e = extents.get(g) ?? { box: new THREE.Box3(), at: 0, sure: true }
  e.at = now
  e.sure = true
  g.traverse((o) => {
    // a light that goes would have every material made anew; what is never culled does not know its own size
    if ((o as THREE.Light).isLight || !o.frustumCulled) e.sure = false
    // copies that were placed after the last look
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).boundingBox = null
  })
  if (e.sure) e.box.union(measured.setFromObject(g))
  extents.delete(g)
  extents.set(g, e)
  return e
}

const asBox = ({ min, max }: THREE.Box3): Box | null =>
  [min.x, max.x, min.z, max.z, max.y].every(Number.isFinite) ? { minX: min.x - PAD, maxX: max.x + PAD, minZ: min.z - PAD, maxZ: max.z + PAD, top: max.y + PAD } : null

/* ------------------------------------------------------------------ */
/* Batches and copies                                                  */
/* ------------------------------------------------------------------ */

/** Meshes that hold several works of one room (models/staticBatch.tsx), each asked for its own box. */
const pieces = new Map<THREE.Object3D, ZoneId>()
export function clipPiece(o: THREE.Object3D, zone: ZoneId) {
  pieces.set(o, zone)
}
export const unclipPiece = (o: THREE.Object3D) => void pieces.delete(o)

/** Copies of one model over a wide ground or several rooms: `some` stands in for `all` and draws those in sight. */
interface Copies { all: THREE.InstancedMesh; some: THREE.InstancedMesh; boxes: (Box | null)[]; zones?: readonly ZoneId[]; version: number; shown: string }
const copies = new Map<THREE.InstancedMesh, Copies>()
/** Draws of an instanced mesh only the copies in sight; `zones`: the room of each copy, where they stand in several. */
export function clipCopies(all: THREE.InstancedMesh, zones?: readonly ZoneId[]): () => void {
  const some = new THREE.InstancedMesh(all.geometry, all.material, all.count)
  some.name = all.name
  some.visible = false
  some.count = 0 // until it is first shown it has no size of its own
  some.castShadow = all.castShadow
  some.receiveShadow = all.receiveShadow
  some.renderOrder = all.renderOrder
  some.raycast = () => {}
  all.parent?.add(some)
  copies.set(all, { all, some, boxes: [], zones, version: -1, shown: '' })
  return () => {
    copies.delete(all)
    some.removeFromParent()
    some.dispose()
  }
}

const matrix = new THREE.Matrix4()
function measureCopies(c: Copies) {
  c.version = c.all.instanceMatrix.version
  c.shown = ''
  const g = c.all.geometry
  if (!g.boundingBox) g.computeBoundingBox()
  c.boxes = Array.from({ length: c.all.count }, (_, i) => {
    c.all.getMatrixAt(i, matrix)
    return asBox(measured.copy(g.boundingBox!).applyMatrix4(matrix.premultiply(c.all.matrixWorld)))
  })
}

/* ------------------------------------------------------------------ */
/* The clipping                                                        */
/* ------------------------------------------------------------------ */

const eye = new THREE.Vector3()
let view: ((box: Box) => boolean) | null = null

function hide(o: THREE.Object3D) {
  o.visible = false
  culling.hidden.push(o)
}
const standIns: THREE.InstancedMesh[] = []

/** The nearest room group round an object, and whether all above it is shown. */
function owner(o: THREE.Object3D, groups: ReadonlyMap<THREE.Object3D, readonly ZoneId[]>): readonly ZoneId[] | null {
  let zones: readonly ZoneId[] | null = null
  for (let p = o.parent; p; p = p.parent) {
    if (!p.visible) return null
    zones ??= groups.get(p) ?? null
  }
  return zones
}

/** Takes out of the picture what no line from this eye reaches in the other rooms than `here`. */
export function clipTo(camera: THREE.Camera, groups: ReadonlyMap<THREE.Object3D, readonly ZoneId[]>, here: ZoneId) {
  const e = camera.matrixWorld.elements
  // the walls end at the floor: from under it they hide nothing
  if (e[13] < 0) return
  if (!view || eye.x !== e[12] || eye.y !== e[13] || eye.z !== e[14]) {
    eye.set(e[12], e[13], e[14])
    view = viewFrom(BLOCKERS, eye.x, eye.y, eye.z)
  }
  const now = performance.now()
  // the oldest boxes are renewed first, and new ones have a share of their own: on a slow machine none waits for ever
  for (const [o, x] of [...extents].slice(0, 4)) {
    if (!groups.has(o) && !pieces.has(o)) extents.delete(o)
    else if (now - x.at > EVERY_MS) extentOf(o, now)
  }
  let fresh = 8
  const outOfSight = (o: THREE.Object3D) => {
    const x = extents.get(o) ?? (fresh-- > 0 ? extentOf(o, now) : null)
    const box = x?.sure ? asBox(x.box) : null
    return box !== null && !view!(box)
  }
  for (const [g, zones] of groups) if (g.visible && !zones.includes(here) && outOfSight(g)) hide(g)
  for (const [o, zone] of pieces) if (o.visible && zone !== here && o.parent?.parent?.visible && outOfSight(o)) hide(o)
  for (const c of copies.values()) {
    const zones = c.all.visible ? owner(c.all, groups) : null
    if (!zones || (!c.zones && zones.includes(here))) continue
    // the model or its stand-in still waits for its programs (effects/Precompile.tsx)
    if (heldBack(c.all) || heldBack(c.some)) continue
    if (c.version !== c.all.instanceMatrix.version || c.boxes.length !== c.all.count) measureCopies(c)
    const keep: number[] = []
    c.boxes.forEach((b, i) => (!b || c.zones?.[i] === here || view!(b)) && keep.push(i))
    if (keep.length === c.boxes.length) continue
    hide(c.all)
    if (!keep.length) continue
    const key = keep.join()
    if (key !== c.shown) {
      c.shown = key
      keep.forEach((i, k) => {
        c.all.getMatrixAt(i, matrix)
        c.some.setMatrixAt(k, matrix)
      })
      c.some.count = keep.length
      c.some.instanceMatrix.needsUpdate = true
      c.some.computeBoundingSphere()
      // see-through things are drawn from far to near by the middle of what they fill: a lantern's glass keeps the turn it has with all its copies
      if ([c.all.material].flat().some((m) => m.transparent)) {
        if (!c.all.boundingSphere) c.all.computeBoundingSphere()
        c.some.boundingSphere!.copy(c.all.boundingSphere!)
      }
    }
    c.some.visible = true
    standIns.push(c.some)
  }
}

/** Shows everything again. */
export function unclip() {
  for (const o of culling.hidden) o.visible = true
  for (const o of standIns) o.visible = false
  culling.hidden.length = 0
  standIns.length = 0
}
