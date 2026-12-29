/**
 * The walls that stop the eye (navigation/openView.ts), each as convex outlines that lie within the true wall: whatever
 * they hide, the wall hides. Of the gallery ring only what stands behind its niches counts, so that no work in a niche is
 * hidden by the part that is cut out for it. Left out are the pierced screens, the clay formations, the low rims and the
 * walls along the walk, which open in window slots (architecture/Serpentine.tsx).
 */
import { WALLS, type WallBox, type WallKind } from '../config/layout'
import { REGISTER_NICHE, B_NICHE_SIZE } from '../architecture/registerGeometry'
import { outlined, type Blocker } from './openView'

export const SOLID: ReadonlySet<WallKind> = new Set<WallKind>(['drum', 'notch', 'annex', 'description', 'inner-main', 'hallway', 'satellite', 'red-room'])
/** Reveals, panels and joints are no deeper in a face than this (m). */
const FACE = 0.1

function outlines(w: WallBox): Blocker[] {
  const s = w.shape!
  // F has a rounded head: it is only sure to stand in the way up to here (Wall.tsx)
  const top = w.kind === 'inner-main' ? w.max[1] - 0.6 : w.max[1]
  const half = s.thickness / 2
  if (s.kind === 'seg') {
    const l = Math.hypot(s.bx - s.ax, s.bz - s.az)
    const nx = (-(s.bz - s.az) / l) * (half - FACE), nz = ((s.bx - s.ax) / l) * (half - FACE)
    return [outlined([s.ax + nx, s.az + nz, s.bx + nx, s.bz + nz, s.bx - nx, s.bz - nz, s.ax - nx, s.az - nz], top)]
  }
  const inner = s.r - half + (w.id === 'drum-ring' ? Math.max(REGISTER_NICHE.depth, B_NICHE_SIZE.depth) + 0.02 : FACE)
  const outer = s.r + half - FACE
  // as long as its inner side, a straight line, stays in the inner half of the wall
  const step = 2 * Math.acos(inner / ((inner + outer) / 2))
  const n = Math.ceil((s.a1 - s.a0) / step)
  const at = Array.from({ length: n + 1 }, (_, i) => s.a0 + ((s.a1 - s.a0) * i) / n)
  const near = inner / Math.cos((s.a1 - s.a0) / n / 2)
  const p = (r: number, a: number) => [s.cx + r * Math.cos(a), s.cz + r * Math.sin(a)]
  return at.slice(1).map((b, i) => outlined([...p(near, at[i]), ...p(outer, at[i]), ...p(outer, b), ...p(near, b)], top))
}

export const BLOCKERS: readonly Blocker[] = WALLS.filter((w) => SOLID.has(w.kind) && w.min[1] < 0.01).flatMap(outlines)
