import { BENCHES, BENCH_SIZE, PODIUM, PODIUM_SLOTS, shapeContains, WALLS, ZONES, type WallBox } from '../config/layout'
import { SCENE_OBJECTS } from '../config/objects'
import { FLOOR_PLAN } from '../config/plan'
import { translate, type Lang } from '../i18n/core'
import { zoneName } from '../i18n/zones'
import type { Box, Ground, Name, Solid } from './placeNames'

/**
 * Marks and labels are sized in plan metres: the grand plan is about 2.2 times the size of the
 * pavilion they were drawn for, so they grow with it and keep their size on screen.
 */
export const K = 2.2

export const PLAN_OBJECTS = SCENE_OBJECTS.filter((o) => o.footprint && !['tree', 'planter'].includes(o.kind))

const TURN = Math.PI * 2

function wall(w: WallBox): Solid {
  const box = { x0: w.min[0], y0: w.min[2], x1: w.max[0], y1: w.max[2] }
  const s = w.shape
  if (!s) return { box, near: (x, y, by) => x >= box.x0 - by && x <= box.x1 + by && y >= box.y0 - by && y <= box.y1 + by }
  if (s.kind === 'arc')
    return {
      box,
      near: (x, y, by) => {
        const r = Math.hypot(x - s.cx, y - s.cz)
        if (Math.abs(r - s.r) > s.thickness / 2 + by) return false
        const more = by / Math.max(r, 0.01)
        const span = s.a1 - s.a0 + 2 * more
        const turned = Math.atan2(y - s.cz, x - s.cx) - s.a0 + more
        return span >= TURN || ((turned % TURN) + TURN) % TURN <= span
      },
    }
  const long = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1
  const ux = (s.bx - s.ax) / long
  const uy = (s.bz - s.az) / long
  return {
    box,
    near: (x, y, by) => {
      const along = (x - s.ax) * ux + (y - s.az) * uy
      const across = (y - s.az) * ux - (x - s.ax) * uy
      return along >= -by && along <= long + by && Math.abs(across) <= s.thickness / 2 + by
    },
  }
}

function thing(x: number, z: number, turn: number, w: number, d: number): Solid {
  const ux = Math.cos(turn)
  const uz = -Math.sin(turn)
  const far = Math.hypot(w, d) / 2
  return {
    box: { x0: x - far, y0: z - far, x1: x + far, y1: z + far },
    near: (px, py, by) => Math.abs((px - x) * ux + (py - z) * uz) <= w / 2 + by && Math.abs((py - z) * ux - (px - x) * uz) <= d / 2 + by,
  }
}

/** Is a point in the first outline and in none of the others? Asked row by row, so where a row crosses the outlines is reckoned once. */
function byRows(outlines: [number, number][][]) {
  let row = NaN
  let crossings: number[][] = []
  return (x: number, y: number) => {
    if (y !== row) {
      row = y
      crossings = outlines.map((points) =>
        points.flatMap(([xi, yi], i) => {
          const [xj, yj] = points[(i || points.length) - 1]
          return yi > y !== yj > y ? [((xj - xi) * (y - yi)) / (yj - yi) + xi] : []
        }),
      )
    }
    return crossings.every((xs, n) => (xs.filter((c) => x < c).length % 2 === 1) === (n === 0))
  }
}

let ground: Ground | null = null
export function planGround(): Ground {
  if (ground) return ground
  const B = FLOOR_PLAN.bounds
  const bounds: Box = { x0: B.minX, y0: B.minZ, x1: B.maxX, y1: B.maxZ }
  ground = {
    bounds,
    cell: 0.25,
    rooms: FLOOR_PLAN.zones.map(({ id }) => {
      const { rect, shape } = ZONES.find((z) => z.id === id)!
      const within = shape && (shape.kind === 'poly' ? byRows([shape.points, ...(shape.holes ?? [])]) : (x: number, y: number) => shapeContains(shape, x, y))
      return {
        id,
        box: { x0: rect.minX, y0: rect.minZ, x1: rect.maxX, y1: rect.maxZ },
        has: (x: number, y: number) => (within ? within(x, y) : x >= rect.minX && x <= rect.maxX && y >= rect.minZ && y <= rect.maxZ),
        open: id === 'entrance-court',
      }
    }),
    walls: WALLS.filter((w) => w.kind !== 'boundary' && w.kind !== 'plinth' && w.collide !== false).map(wall),
    things: [
      ...BENCHES.map((b) => thing(b.x, b.z, b.along === 'x' ? 0 : Math.PI / 2, BENCH_SIZE.length, BENCH_SIZE.depth)),
      ...PODIUM_SLOTS.map((p) => thing(p.x, p.z, p.rotationY, PODIUM.size * 1.6, PODIUM.size * 1.6)),
      ...PLAN_OBJECTS.map((o) => thing(o.position[0], o.position[2], ((o.rotationDeg ?? 0) * Math.PI) / 180, o.footprint![0], o.footprint![1])),
    ],
    taken: [{ x0: bounds.x0, y0: bounds.y0, x1: bounds.x0 + 3.2, y1: bounds.y0 + 4 }],
  }
  return ground
}

export function roomNames(lang: Lang): Name[] {
  return FLOOR_PLAN.zones.map((z): Name => {
    const own = { room: z.id, text: zoneName(z.id, lang, true), at: [z.cx, z.cz] as [number, number] }
    if (z.id.startsWith('ring-'))
      return { ...own, text: translate(lang, 'map.gallery'), size: 0.72 * K, letter: { text: z.id.slice(-1).toUpperCase(), size: 2.3 * K, word: -1.75 * K, base: 0.35 * K } }
    if (z.id === 'entrance-court') return { ...own, size: 1.05 * K }
    if (z.id.startsWith('parikrama-')) return { ...own, size: 0.5 * K }
    return { ...own, size: 0.7 * K }
  })
}
