/** Which of the sourced pieces stand on which plinth of the Wine Hall, for its label cards. */
import { DEG, type Vec3 } from '../config/museum'
import type { SceneObjectConfig } from '../config/objects'

/** models/winePlinth.tsx's rail: top, tilt, depth up the slope and its distance in front of the plinth. */
export const PLINTH_RAIL = { top: 0.95, tiltDeg: 15, depth: 0.11, offset: 0.16 } as const

export interface PlinthLabel {
  id: string
  position: Vec3
  rotationY: number
  /** The rail's width (the plate is min(0.9, 0.6 × plinth width)). */
  width: number
  /** The plinth's depth (the rail stands `offset` in front of its front face). */
  depth: number
  plate: number
  top: number
  offset: number
  pieces: SceneObjectConfig[]
}

const numProp = (o: SceneObjectConfig, k: string, d: number) => {
  const v = o.props?.[k]
  return typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : d
}

/** Every wine plinth with sourced pieces standing on it, and those pieces in order across it. */
export function plinthLabels(objects: readonly SceneObjectConfig[]): PlinthLabel[] {
  const pieces = objects.filter((o) => o.kind === 'sourced-model')
  const out: PlinthLabel[] = []
  for (const p of objects) {
    if (p.kind !== 'wine-plinth') continue
    const W = Math.max(0.3, numProp(p, 'width', 2.4))
    const D = Math.max(0.3, numProp(p, 'depth', 0.9))
    const r = (p.rotationDeg ?? 0) * DEG
    const c = Math.cos(r)
    const sn = Math.sin(r)
    // world → the plinth's frame (three's y rotation: world = (x c + z s, −x s + z c))
    const local = (o: SceneObjectConfig) => {
      const dx = o.position[0] - p.position[0]
      const dz = o.position[2] - p.position[2]
      return [dx * c - dz * sn, dx * sn + dz * c] as const
    }
    const on = pieces
      .map((o) => ({ o, l: local(o) }))
      .filter(({ l }) => Math.abs(l[0]) <= W / 2 + 0.05 && Math.abs(l[1]) <= D / 2 + 0.05)
      .sort((a, b) => a.l[0] - b.l[0])
      .map(({ o }) => o)
    if (!on.length) continue
    out.push({ id: p.id, position: p.position, rotationY: r, width: Math.min(0.9, W * 0.6) - 0.02, depth: D, plate: numProp(p, 'plate', PLINTH_RAIL.depth), top: numProp(p, 'railTop', PLINTH_RAIL.top), offset: numProp(p, 'railOffset', PLINTH_RAIL.offset), pieces: on })
  }
  return out
}
