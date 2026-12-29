/**
 * Works out src/museum/navigation/sightTable.ts: which zones can be seen from every square metre of the floor.
 *   npx tsx scripts/sight.ts
 *
 * From each place of a half-metre lattice, at three eye heights, a fan of rays goes out over the plan. Along each ray the
 * walls it crosses take away the slopes they stand in the way of, each with its true curve and height (the arches with
 * their round heads), and so do the ground and the ceilings; what is left at a zone is seen of that zone. Only what is
 * truly solid stops the eye: the pierced screens, the low rims, the clay formations and the walls along the walk with their
 * window slots do not. A square metre then takes in
 * what is seen from every place within a metre that can be reached from it without a wall between.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import { angleIn, WALLS, zoneDistance, ZONES, zoneAt, type WallBox, type WallKind } from '../src/museum/config/layout'
import { ARCH, DEG, KEY, MUSEUM } from '../src/museum/config/museum'
import { SCENE_OBJECTS } from '../src/museum/config/objects'
import { RED_ROOM, SAT_WALL, SATELLITES, SPHERE_WELL } from '../src/museum/config/satellites'

/** From the lowest eyes a curator can set (sutradhar/settings.ts) to over the highest. */
export const EYES = [1.1, 1.62, 1.95]
const STEP = 0.5
const RAYS = 720
/** How far a ray goes from place to place (m): farther out in longer steps, as the rays spread. */
const pace = (t: number) => Math.max(0.3, t * 0.015)
/** The tallest trees beyond the plinth (m). */
const TREES = 16

/* ------------------------------------------------------------------ */
/* What stops the eye                                                  */
/* ------------------------------------------------------------------ */

const SOLID: ReadonlySet<WallKind> = new Set<WallKind>(['drum', 'notch', 'annex', 'lintel', 'description', 'inner-main', 'hallway', 'satellite', 'red-room'])
const OPAQUE = WALLS.filter((w) => SOLID.has(w.kind))
const ARCHES = { 'arch-e-east': ARCH.eEast, 'arch-e-west': ARCH.eWest, 'arch-d': ARCH.d } as const

/** Where a wall begins: an arch at its round head (Arches.tsx), any other as its box says, or in the ground, so that nobody looks through under it. */
function foot(w: WallBox, x: number, z: number): number {
  const arch = ARCHES[w.id as keyof typeof ARCHES]
  if (!arch) return w.min[1] < 0.01 ? -Infinity : w.min[1]
  let d = Math.atan2(z, x) - arch.midDeg * DEG
  d = Math.atan2(Math.sin(d), Math.cos(d))
  const half = arch.chord / 2
  const u = KEY.ringC * Math.sin(d)
  return arch.spring + Math.sqrt(Math.max(0, half * half - u * u))
}

/** F has a rounded head: it is only sure to stand in the way up to here (Wall.tsx). */
const top = (w: WallBox) => (w.kind === 'inner-main' ? w.max[1] - 0.6 : w.max[1])

/** Calls `hit` with how far along (x, z) + t (dx, dz) a wall is crossed: a straight one at its middle line, a curved one also at both faces. */
function crossings(w: WallBox, x: number, z: number, dx: number, dz: number, hit: (t: number) => void) {
  const s = w.shape!
  if (s.kind === 'seg') {
    const ex = s.bx - s.ax
    const ez = s.bz - s.az
    const den = dx * ez - dz * ex
    if (Math.abs(den) < 1e-12) return
    const t = ((s.ax - x) * ez - (s.az - z) * ex) / den
    const u = ((s.ax - x) * dz - (s.az - z) * dx) / den
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) hit(t)
    return
  }
  const ox = x - s.cx
  const oz = z - s.cz
  const a = dx * dx + dz * dz
  const b = ox * dx + oz * dz
  const o = ox * ox + oz * oz
  for (let k = -1; k <= 1; k++) {
    const r = s.r + (k * s.thickness) / 2
    const q = b * b - a * (o - r * r)
    if (q <= 0) continue
    const e = Math.sqrt(q)
    const t0 = (-b - e) / a
    const t1 = (-b + e) / a
    if (t0 > 0 && angleIn(Math.atan2(oz + t0 * dz, ox + t0 * dx), s.a0, s.a1, 1e-6)) hit(t0)
    if (t1 > 0 && angleIn(Math.atan2(oz + t1 * dz, ox + t1 * dx), s.a0, s.a1, 1e-6)) hit(t1)
  }
}

const inAnnex = (x: number, z: number) => Math.abs(x) < KEY.annexOuterHalf && z > 0 && z < KEY.annexOuterZ

/** Height of the ceiling over a place (the collar over the oculus); Infinity under the open sky. */
export function ceiling(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r < KEY.ringC) return r < MUSEUM.dome.terraces[0].r0 ? KEY.domeTop : KEY.domeCentreY + Math.sqrt(KEY.domeSphereR ** 2 - r * r)
  const deg = Math.atan2(z, x) / DEG
  if (r < KEY.lobeC && (deg > MUSEUM.drum.neNotchDeg || deg < MUSEUM.drum.dNotchDeg - 360)) return KEY.ceiling
  if (inAnnex(x, z)) return KEY.ceiling
  if (r > SAT_WALL.innerC && r < SAT_WALL.outerC) {
    const s = SATELLITES.find((s) => deg > s.fromDeg && deg < s.toDeg)
    if (!s) return Infinity
    // the Red Room rises through the Library's roof; the theatre has a barrel vault from wall to wall
    if (Math.hypot(x - RED_ROOM.cx, z - RED_ROOM.cz) < RED_ROOM.r + RED_ROOM.t / 2) return RED_ROOM.height
    const u = (2 * (r - SAT_WALL.innerC)) / (SAT_WALL.outerC - SAT_WALL.innerC) - 1
    return s.height + ((s.vaultApex ?? s.height) - s.height) * (1 - u * u)
  }
  return Infinity
}

/** Where (x, z) + t (dx, dz), from t = 0 to 1, goes into and out of a straight wall of full thickness, or through the flat ends of a curved one. */
function through(w: WallBox, x: number, z: number, dx: number, dz: number): number[] {
  const s = w.shape!
  if (s.kind === 'arc')
    return [s.a0, s.a1].flatMap((a) => {
      const ux = Math.cos(a)
      const uz = Math.sin(a)
      const t = ((z - s.cz) * ux - (x - s.cx) * uz) / (dx * uz - dz * ux)
      const r = (x + t * dx - s.cx) * ux + (z + t * dz - s.cz) * uz
      return t > 0 && t < 1 && Math.abs(r - s.r) < s.thickness / 2 ? [t] : []
    })
  const len = Math.hypot(s.bx - s.ax, s.bz - s.az)
  const ux = (s.bx - s.ax) / len
  const uz = (s.bz - s.az) / len
  let lo = 0
  let hi = 1
  for (const [at, go, from, to] of [
    [(x - s.ax) * ux + (z - s.az) * uz, dx * ux + dz * uz, 0, len],
    [(z - s.az) * ux - (x - s.ax) * uz, dz * ux - dx * uz, -s.thickness / 2, s.thickness / 2],
  ]) {
    if (Math.abs(go) < 1e-12) {
      if (at < from || at > to) return []
      continue
    }
    const [p, q] = [(from - at) / go, (to - at) / go]
    lo = Math.max(lo, Math.min(p, q))
    hi = Math.min(hi, Math.max(p, q))
  }
  return lo < hi ? [lo, hi] : []
}

/** Whether nothing solid stands between two points: no wall, and no roof (a roof and all above it). */
export function clear(a: readonly number[], b: readonly number[]): boolean {
  const dx = b[0] - a[0]
  const dz = b[2] - a[2]
  let open = true
  for (const w of OPAQUE) {
    // the rays of the table know a straight wall by its middle line and a curved one by its faces, which leaves the corners
    // at their ends open: enough for a table that may hold too much. A single line is asked exactly
    for (const t of through(w, a[0], a[2], dx, dz)) {
      const y = a[1] + (b[1] - a[1]) * t
      if (y < top(w) && y > foot(w, a[0] + dx * t, a[2] + dz * t)) return false
    }
    crossings(w, a[0], a[2], dx, dz, (t) => {
      if (t >= 1) return
      const y = a[1] + (b[1] - a[1]) * t
      if (y < top(w) && y > foot(w, a[0] + dx * t, a[2] + dz * t)) open = false
    })
    if (!open) return false
  }
  const n = Math.ceil(Math.hypot(dx, dz) / 0.25)
  for (let i = 1; i < n; i++) {
    const t = i / n
    const y = a[1] + (b[1] - a[1]) * t
    if (y > ceiling(a[0] + dx * t, a[2] + dz * t)) return false
  }
  return true
}

/** Whether a place lies within a wall, or within `more` metres of its faces; `over` also asks the walls over doors and arches. */
const inWall = (x: number, z: number, more = 0, over = false) =>
  OPAQUE.some((w) => {
    const s = w.shape!
    if (!over && w.min[1] > 1) return false
    if (s.kind === 'arc') return Math.abs(Math.hypot(x - s.cx, z - s.cz) - s.r) < s.thickness / 2 + more && angleIn(Math.atan2(z - s.cz, x - s.cx), s.a0, s.a1)
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az)
    const u = ((x - s.ax) * (s.bx - s.ax) + (z - s.az) * (s.bz - s.az)) / len
    return u > 0 && u < len && Math.abs((x - s.ax) * (s.bz - s.az) - (z - s.az) * (s.bx - s.ax)) / len < s.thickness / 2 + more
  })
/** Whether a wall stands between two places of the floor. */
const walled = (ax: number, az: number, bx: number, bz: number) => {
  let hit = false
  for (const w of OPAQUE) if (w.min[1] < 1) crossings(w, ax, az, bx - ax, bz - az, (t) => (hit ||= t < 1))
  return hit
}

/* ------------------------------------------------------------------ */
/* What there is to see                                                */
/* ------------------------------------------------------------------ */

export const MIN = { x: -36, z: -36 }
const MAX = { x: 36, z: 70 }
const FINE = 0.25
const FX = (MAX.x - MIN.x) / FINE
const FZ = (MAX.z - MIN.z) / FINE
const bit = Object.fromEntries(ZONES.map((z, i) => [z.id, 1 << i])) as Record<string, number>
const OUTSIDE = bit['entrance-court']

/** The heights between which a zone holds anything. */
const RANGE: Record<string, [number, number]> = {
  'entrance-court': [0, TREES],
  inner: [0, KEY.domeTop],
  theatre: [0, 8],
  library: [0, RED_ROOM.height],
}
const range = ZONES.map((z) => RANGE[z.id] ?? [0, z.outdoor ? 4 : z.height])

/**
 * The zones over every quarter of a metre of the plan. The three upper and sunken places are left out: whatever is drawn
 * for them also belongs to the ground zones it stands over (the balcony to the galleries, the well's rim to the forecourt).
 */
const PLAN = (() => {
  const out = new Int32Array(FX * FZ)
  for (let j = 0; j < FZ; j++)
    for (let i = 0; i < FX; i++) {
      const x = MIN.x + (i + 0.5) * FINE
      const z = MIN.z + (j + 0.5) * FINE
      let m = bit[zoneAt(x, z)?.id ?? '']
      if (!m && Math.hypot(x, z) > MUSEUM.landscape.r) m = OUTSIDE
      if (Math.hypot(x - SPHERE_WELL.cx, z - SPHERE_WELL.cz) < SPHERE_WELL.rimR + 0.2) m |= OUTSIDE
      out[j * FX + i] = m
    }
  // what stands a little over the edge of its zone is seen where it stands
  for (const o of SCENE_OBJECTS) {
    const [x, , z] = o.position
    if ((x === 0 && z === 0) || zoneAt(x, z)?.id === o.zone) continue
    for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) {
      const cx = MIN.x + (i + 0.5) * FINE
      const cz = MIN.z + (j + 0.5) * FINE
      if (Math.hypot(cx - x, cz - z) < 1.2 && !walled(x, z, cx, cz)) out[j * FX + i] |= bit[o.zone]
    }
  }
  // inside the walls themselves, and in the depth of a doorway, there is nothing to look for
  for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) if (out[j * FX + i] && inWall(MIN.x + (i + 0.5) * FINE, MIN.z + (j + 0.5) * FINE, 0.1, true)) out[j * FX + i] = 0
  return out
})()

/** The ceilings over the same places. */
const ROOFS = Float32Array.from({ length: FX * FZ }, (_, k) => ceiling(MIN.x + ((k % FX) + 0.5) * FINE, MIN.z + (Math.floor(k / FX) + 0.5) * FINE))

/* ------------------------------------------------------------------ */
/* The fan of rays                                                     */
/* ------------------------------------------------------------------ */

/** Slopes still open along a ray: pairs from, to. */
const open: number[] = []
/** Takes the slopes from lo to hi away. */
function shut(lo: number, hi: number) {
  for (let k = open.length - 2; k >= 0; k -= 2) {
    const a = open[k]
    const b = open[k + 1]
    if (b <= lo || a >= hi) continue
    const under = lo - a > 1e-3
    const over = b - hi > 1e-3
    if (under && over) open.splice(k + 1, 0, lo, hi)
    else if (under) open[k + 1] = lo
    else if (over) open[k] = hi
    else open.splice(k, 2)
  }
}

const fan = (rays: number) => Array.from({ length: rays }, (_, k) => ((k + 0.37) / rays) * Math.PI * 2)

/** The zones seen from one place, as bits. */
export function look(x: number, z: number, rays = RAYS): number {
  let seen = 0
  const hits: { t: number; foot: number; top: number }[][] = Array.from({ length: rays }, () => [])
  const angles = fan(rays)
  for (const w of OPAQUE) {
    // only the rays towards a wall can cross it
    let from = 0
    let n = rays
    const s = w.shape!
    if (s.kind === 'seg') {
      const a = Math.atan2(s.az - z, s.ax - x)
      const turn = Math.atan2(s.bz - z, s.bx - x) - a
      const d = Math.atan2(Math.sin(turn), Math.cos(turn))
      from = Math.floor(((d < 0 ? a + d : a) / (Math.PI * 2)) * rays) - 1
      n = Math.ceil((Math.abs(d) / (Math.PI * 2)) * rays) + 3
    }
    for (let i = 0; i < Math.min(n, rays); i++) {
      const k = (((from + i) % rays) + rays) % rays
      const dx = Math.cos(angles[k])
      const dz = Math.sin(angles[k])
      crossings(w, x, z, dx, dz, (t) => hits[k].push({ t, foot: foot(w, x + dx * t, z + dz * t), top: top(w) }))
    }
  }
  for (let k = 0; k < rays; k++) {
    const dx = Math.cos(angles[k])
    const dz = Math.sin(angles[k])
    const met = hits[k].sort((p, q) => p.t - q.t)
    for (const eye of EYES) {
      open.splice(0, open.length, -3, 8)
      let h = 0
      for (let t = 0.15; open.length; t += pace(t)) {
        const step = pace(t)
        for (; h < met.length && met[h].t < t; h++) shut(met[h].foot > 0 ? (met[h].foot - eye) / met[h].t : -9, (met[h].top - eye) / met[h].t)
        const px = x + dx * t
        const pz = z + dz * t
        const i = Math.floor((px - MIN.x) / FINE)
        const j = Math.floor((pz - MIN.z) / FINE)
        if (i < 0 || j < 0 || i >= FX || j >= FZ) {
          for (let q = 0; q < open.length; q += 2) if (open[q] < (TREES - eye) / t) seen |= OUTSIDE
          break
        }
        let m = PLAN[j * FX + i] & ~seen
        for (let n = 0; m; n++, m >>= 1) if (m & 1) for (let q = 0; q < open.length; q += 2) if (open[q] < (range[n][1] - eye) / t && open[q + 1] > (range[n][0] - eye) / t) seen |= 1 << n
        shut(-9, -eye / (t + step / 2))
        const c = ROOFS[j * FX + i]
        if (c < Infinity) shut((c - eye) / t, 9)
      }
    }
  }
  return seen
}

/* ------------------------------------------------------------------ */
/* The table                                                           */
/* ------------------------------------------------------------------ */

/** Where somebody can stand: on the floor of a zone or on a threshold, not in a wall. */
export const stands = (x: number, z: number) => (!!zoneAt(x, z) || ZONES.some((q) => !q.level && zoneDistance(q, x, z) < 0.7)) && !inWall(x, z)

const nx = (MAX.x - MIN.x) / STEP
const nz = (MAX.z - MIN.z) / STEP
const px = (i: number) => MIN.x + (i + 0.5) * STEP
const pz = (j: number) => MIN.z + (j + 0.5) * STEP

/** What is seen from each place of every nth row of the lattice, from row `first` on. */
function part(first: number, every: number): [number, number][] {
  const out: [number, number][] = []
  for (let j = first; j < nz; j += every) for (let i = 0; i < nx; i++) if (stands(px(i), pz(j))) out.push([j * nx + i, look(px(i), pz(j))])
  return out
}

/** The whole lattice, worked out by as many processes as there are processors. */
async function lattice(): Promise<Int32Array> {
  const n = os.availableParallelism()
  const seen = new Int32Array(nx * nz)
  await Promise.all(
    Array.from({ length: n }, (_, k) =>
      new Promise<void>((done, fail) => {
        const p = spawn(process.execPath, [...process.execArgv, process.argv[1], `--part=${k}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] })
        let text = ''
        p.stdout.on('data', (d) => (text += d))
        p.on('close', (code) => {
          if (code) return fail(new Error(`part ${k} ended with ${code}`))
          for (const [at, set] of JSON.parse(text) as [number, number][]) seen[at] = set
          done()
        })
      }),
    ),
  )
  return seen
}

function table(seen: Int32Array) {
  const sets: number[] = []
  const cells: string[] = []
  const reach = Math.round(1 / STEP)
  for (let j = 0; j < nz; j += 2) {
    let row = ''
    for (let i = 0; i < nx; i += 2) {
      let all = 0
      const own = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].filter(([a, b]) => seen[b * nx + a])
      for (let b = Math.max(0, j - reach); own.length && b < Math.min(nz, j + 2 + reach); b++)
        for (let a = Math.max(0, i - reach); a < Math.min(nx, i + 2 + reach); a++) {
          const s = seen[b * nx + a]
          if (s & ~all && own.some(([c, d]) => (c === a && d === b) || !walled(px(c), pz(d), px(a), pz(b)))) all |= s
        }
      const n = all ? sets.indexOf(all) + 1 || sets.push(all) : 0
      row += n.toString(36).padStart(2, '0')
    }
    cells.push(row)
  }
  return { sets, cells }
}

function written(seen: Int32Array): string {
  const t = table(seen)
  return `/** Made by scripts/sight.ts from the walls and zones (config/layout.ts); see sight.ts. */
import type { ZoneId } from '../config/layout'

export const MIN_X = ${MIN.x}
export const MIN_Z = ${MIN.z}
/** The bits of a set, from the lowest. */
export const ORDER: readonly ZoneId[] = [${ZONES.map((z) => `'${z.id}'`).join(', ')}]
export const SETS: readonly number[] = [${t.sets.join(', ')}]
/** Rows from north to south; two signs (base 36) a square metre: the number of its set, 00 where nobody can stand. */
export const CELLS: readonly string[] = [
${t.cells.map((c) => `  '${c}',`).join('\n')}
]
`
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/sight.ts')) {
  const [k, n] = (process.argv[2]?.match(/^--part=(\d+)\/(\d+)$/) ?? []).slice(1).map(Number)
  if (n) process.stdout.write(JSON.stringify(part(k, n)))
  else void lattice().then((seen) => fs.writeFileSync('src/museum/navigation/sightTable.ts', written(seen)))
}
