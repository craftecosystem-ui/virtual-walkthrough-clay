/**
 * What the walls leave open to an eye, and whether a box can be seen through it. No doors are listed: a doorway is where
 * no wall stands. Seen from above, the corners of the walls divide the view round the eye into sectors, and within one of
 * them a wall stands in the way over its whole width or not at all. So a box is out of sight if in every sector it reaches
 * into some wall stands nearer than it and as high as it needs. The answer is exact in the plan; lintels and ceilings are
 * left out of it, so that it may keep something that cannot be seen, and never leaves out something that can.
 *
 * A wall is an upright rectangle, or stands on any convex outline; a round one is built of several that share their edges.
 */
export interface Box { minX: number; maxX: number; minZ: number; maxZ: number; top: number; bottom?: number }
export interface Blocker extends Box {
  /** The corners x, z, x, z … of a convex outline, either way round; without them the rectangle itself. */
  plan?: readonly number[]
}

const TURN = Math.PI * 2
/** Within a sector, this far from its edges, so that a ray does not graze a corner. */
const IN = 1e-7
/** A wall this close to the eye hides nothing (m): the camera's near plane may reach into it, and then one looks through it. */
const TOUCHING = 0.25

/** A blocker that stands on a convex outline. */
export function outlined(plan: readonly number[], top: number): Blocker {
  const xs = plan.filter((_, i) => i % 2 === 0), zs = plan.filter((_, i) => i % 2)
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), top, plan }
}

const corners = (b: Blocker): readonly number[] => b.plan ?? [b.minX, b.minZ, b.maxX, b.minZ, b.maxX, b.maxZ, b.minX, b.maxZ]
/** Which way round an outline goes: 1 or -1. */
function way(c: readonly number[]): number {
  let a = 0
  for (let i = 0, n = c.length; i < n; i += 2) a += c[i] * c[(i + 3) % n] - c[(i + 2) % n] * c[i + 1]
  return a < 0 ? -1 : 1
}

/** How far along the ray from (x, z) towards (dx, dz) the outline begins; Infinity if the ray misses it, 0 from inside. */
function entry(c: readonly number[], turn: number, x: number, z: number, dx: number, dz: number): number {
  let lo = 0, hi = Infinity
  for (let i = 0, n = c.length; i < n; i += 2) {
    const ax = c[i], az = c[i + 1], ex = c[(i + 2) % n] - ax, ez = c[(i + 3) % n] - az
    // how far inside this edge the ray starts, and how fast it goes further in
    const at = turn * (ex * (z - az) - ez * (x - ax)), go = turn * (ex * dz - ez * dx)
    if (Math.abs(go) < 1e-12) {
      if (at < 0) return Infinity
    } else if (go > 0) lo = Math.max(lo, -at / go)
    else hi = Math.min(hi, -at / go)
  }
  return lo <= hi ? lo : Infinity
}
const within = (c: readonly number[], turn: number, x: number, z: number) => {
  for (let i = 0, n = c.length; i < n; i += 2) if (turn * ((c[(i + 2) % n] - c[i]) * (z - c[i + 1]) - (c[(i + 3) % n] - c[i + 1]) * (x - c[i])) < 0) return false
  return true
}
/** Whether an outline comes closer to a place than TOUCHING, or holds it. */
const touches = (c: readonly number[], turn: number, x: number, z: number) => {
  if (within(c, turn, x, z)) return true
  for (let i = 0, n = c.length; i < n; i += 2) {
    const ex = c[(i + 2) % n] - c[i], ez = c[(i + 3) % n] - c[i + 1], px = x - c[i], pz = z - c[i + 1]
    const t = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez || 1)))
    if (Math.hypot(px - ex * t, pz - ez * t) < TOUCHING) return true
  }
  return false
}
const angle = (dx: number, dz: number) => (Math.atan2(dz, dx) + TURN) % TURN

/** The angles an outline takes up round a place outside it: the first corner's, and how far each of the others lies from it. */
function spread(c: readonly number[], x: number, z: number) {
  const first = angle(c[0] - x, c[1] - z), marks: number[] = []
  let lo = 0, hi = 0
  for (let i = 0; i < c.length; i += 2) {
    let d = angle(c[i] - x, c[i + 1] - z) - first
    if (d > Math.PI) d -= TURN
    if (d < -Math.PI) d += TURN
    marks.push(d)
    lo = Math.min(lo, d)
    hi = Math.max(hi, d)
  }
  return { first, marks, lo, hi }
}

/** The view from one place: tells of a box whether it can be seen. Walls lower than the eye do not count. */
export function viewFrom(walls: readonly Blocker[], x: number, y: number, z: number): (box: Box) => boolean {
  const near = walls.flatMap((w) => {
    const c = corners(w), turn = way(c)
    return w.top > y && !touches(c, turn, x, z) ? [{ c, turn, top: w.top, ...spread(c, x, z) }] : []
  })
  const cuts: number[] = [0, TURN]
  for (const w of near) for (const d of w.marks) cuts.push((w.first + d + TURN) % TURN)
  cuts.sort((a, b) => a - b)
  const edges = cuts.filter((a, i) => !i || a - cuts[i - 1] > IN * 4)
  /** The sector an angle lies in. */
  const sector = (a: number) => {
    let lo = 0, hi = edges.length - 2
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1
      if (edges[m] <= a) lo = m
      else hi = m - 1
    }
    return lo
  }
  // the walls standing in each sector: once round, as a wall may lie across the angle 0
  const stand: (typeof near)[] = edges.slice(1).map(() => [])
  for (const w of near) for (const turn of [-TURN, 0, TURN]) {
    const from = w.first + w.lo + turn, to = w.first + w.hi + turn
    if (to <= 0 || from >= TURN) continue
    for (let s = sector(Math.max(0, from)); s < stand.length && edges[s] < to; s++) {
      const m = (edges[s] + edges[s + 1]) / 2
      if (m > from && m < to) stand[s].push(w)
    }
  }
  return (box) => {
    const c = corners({ ...box, plan: undefined }), round = way(c)
    if (within(c, round, x, z)) return true
    const b = spread(c, x, z)
    /** Whether a wall hides the box along this ray. */
    const hides = (w: (typeof near)[number], a: number) => {
      const dx = Math.cos(a), dz = Math.sin(a), there = entry(c, round, x, z, dx, dz)
      // beside the box's very corner the ray may miss it: nothing of it to hide there
      if (there === Infinity) return true
      const at = entry(w.c, w.turn, x, z, dx, dz)
      return at <= there && (box.top - y) * at <= (w.top - y) * there
    }
    // the parts of the view between the box's own corners and those of the walls
    for (const turn of [-TURN, 0, TURN]) {
      const lo = Math.max(0, b.first + b.lo + turn), hi = Math.min(TURN, b.first + b.hi + turn)
      if (hi - lo <= IN * 4) continue
      const marks = b.marks.map((d) => b.first + d + turn)
      for (let s = sector(lo); s < stand.length && edges[s] < hi; s++) {
        const from = Math.max(edges[s], lo), to = Math.min(edges[s + 1], hi)
        if (to - from <= IN * 4) continue
        const at = [from, ...marks.filter((m) => m > from && m < to), to].sort((p, q) => p - q)
        for (let i = 1; i < at.length; i++) {
          if (at[i] - at[i - 1] <= IN * 4) continue
          const rays = [at[i - 1] + IN, (at[i - 1] + at[i]) / 2, at[i] - IN]
          if (!stand[s].some((w) => rays.every((a) => hides(w, a)))) return true
        }
      }
    }
    return false
  }
}
