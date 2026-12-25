import { MUSEUM } from '../config/museum'
import { getItem } from '../interaction/registry'
import { visitor, type WalkTarget } from '../state/visitor'
import { useMuseum, type SelectionKind } from '../state/store'
import { resolveCircle } from './collision'
import { usePerch } from './perch'
import { markGoal } from './goalMark'
import { findWay } from './way'
import { setting } from '../sutradhar/settings'

/** Sets off for a target, round whatever stands in between; without a way it goes straight and slides, as far as it gets. */
export function setOff(target: WalkTarget) {
  const way = findWay(visitor, target)
  const path = way?.path ?? []
  const t: WalkTarget = { ...target }
  if (way && path.length > 1) {
    t.via = path.slice(0, -1)
    t.lead = !useMuseum.getState().reducedMotion
  }
  // no foot gets all the way there: as near as it can
  if (way && !way.whole && path.length) Object.assign(t, path[path.length - 1])
  visitor.walkTarget = t
  return t
}

/** Walk the visitor to a comfortable viewing position in front of an item and turn to face it. */
export function focusOn(kind: SelectionKind, id: string, onArrive?: () => void) {
  const item = getItem(kind, id)
  if (!item) return false
  if (!setting('works', 'approach')) {
    if (onArrive) window.setTimeout(onArrive, 0)
    return true
  }
  const [cx, cy, cz] = item.center
  const [nx, , nz] = item.normal
  const [w, h] = item.size
  const dist = item.viewDistance ?? Math.min(3.0, Math.max(1.7, Math.max(w, h) * 1.05 + 0.85))
  const p = resolveCircle(cx + nx * dist, cz + nz * dist, MUSEUM.visitor.collisionRadius + 0.02)
  const dx = cx - p.x
  const dz = cz - p.z
  const horiz = Math.max(0.3, Math.hypot(dx, dz))
  const yaw = Math.atan2(-dx, -dz)
  const pitch = Math.atan2(cy - MUSEUM.visitor.eyeHeight, horiz) * 0.85
  if (useMuseum.getState().reducedMotion) {
    // Reduced motion: no camera glide — cut straight to the viewing position.
    Object.assign(visitor, { x: p.x, z: p.z, yaw, pitch, vx: 0, vz: 0, walkTarget: null })
    if (onArrive) window.setTimeout(onArrive, 0)
    return true
  }
  setOff({ x: p.x, z: p.z, yaw, pitch, onArrive })
  return true
}

/** Walk to a floor point (click-to-walk); `y` is the floor's height there, for the mark the click leaves. */
export function walkTo(x: number, z: number, y = 0) {
  const p = resolveCircle(x, z, MUSEUM.visitor.collisionRadius + 0.02)
  // on a perch or a ride a click on the floor goes nowhere (VisitorController): no mark either
  const { perch, ride } = usePerch.getState()
  if (perch || ride) return
  markGoal(setOff({ x: p.x, z: p.z }), y)
}
