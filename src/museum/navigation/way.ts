/**
 * Finding the way for a click on the floor or on a work: round the podiums, the curved walls and the furniture, and
 * through the doors, instead of sliding along whatever stands in between and giving up.
 *
 * A straight way is taken straight. Otherwise A* over a grid of `CELL` metres (each square asks the colliders once and
 * is remembered: they never change during a visit), then the string is pulled tight, so only the corners stay. The
 * guided tour keeps its own waypoints (tour/pathing.ts); its `segmentClear` is the test used here.
 */
import { MUSEUM } from '../config/museum'
import { segmentClear, type P2 } from '../tour/pathing'
import { COLLIDERS, pointDistance, resolveCircle, whenGatesChange, type Collider } from './collision'

export interface Way {
  /** The corners still to pass, the goal last (never empty). */
  path: P2[]
  /** It ends where one asked to go; otherwise as near as one can get on foot. */
  whole: boolean
}

const R = MUSEUM.visitor.collisionRadius
const CELL = 0.3
/** Room kept on a way: a little more than the body, so it never brushes along. */
const CLEAR = R + 0.05
/** Squares looked at before giving up: the whole site is about 100 m across, no search needs more. */
const MOST = 60000
/** A place shut in by fewer squares than this (a bed in a courtyard) is found out at once, and only its near side is looked for. */
const SHUT = 1500
const MOST_SHUT = 6000
const N = 4096
const key = (i: number, j: number) => (i + N / 2) * N + (j + N / 2)

/** The colliders by the squares of `BUCKET` metres they reach into, so a step asks two or three of them and not all. */
const BUCKET = 3
const near = new Map<number, Collider[]>()
const bucket = (v: number) => Math.floor(v / BUCKET)
const known = new Map<number, boolean>()
function sort() {
  near.clear()
  known.clear()
  for (const c of COLLIDERS)
    for (let i = bucket(c.minX - CLEAR); i <= bucket(c.maxX + CLEAR); i++)
      for (let j = bucket(c.minZ - CLEAR); j <= bucket(c.maxZ + CLEAR); j++) {
        const l = near.get(key(i, j))
        if (l) l.push(c)
        else near.set(key(i, j), [c])
      }
}
sort()
whenGatesChange(sort)

/** Whether one can stand at the middle of a square. */
function free(i: number, j: number): boolean {
  const k = key(i, j)
  let f = known.get(k)
  if (f === undefined) {
    const x = i * CELL
    const z = j * CELL
    f = !near.get(key(bucket(x), bucket(z)))?.some((c) => x > c.minX - CLEAR && x < c.maxX + CLEAR && z > c.minZ - CLEAR && z < c.maxZ + CLEAR && pointDistance(c, x, z) < CLEAR)
    known.set(k, f)
  }
  return f
}

const STEPS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
]

/** A binary heap of [square, rank], cheapest first. */
class Heap {
  private a: [number, number][] = []
  get size() {
    return this.a.length
  }
  push(k: number, r: number) {
    const a = this.a
    let i = a.length
    a.push([k, r])
    while (i) {
      const p = (i - 1) >> 1
      if (a[p][1] <= a[i][1]) break
      ;[a[p], a[i]] = [a[i], a[p]]
      i = p
    }
  }
  pop(): number {
    const a = this.a
    const top = a[0][0]
    const last = a.pop()!
    if (a.length) {
      a[0] = last
      for (let i = 0; ; ) {
        let c = 2 * i + 1
        if (c >= a.length) break
        if (c + 1 < a.length && a[c + 1][1] < a[c][1]) c++
        if (a[i][1] <= a[c][1]) break
        ;[a[i], a[c]] = [a[c], a[i]]
        i = c
      }
    }
    return top
  }
}

/** The free squares round a point that can be walked to straight from it (it may stand closer to a wall than `CLEAR`). */
function around(p: P2): [number, number][] {
  const ci = Math.round(p.x / CELL)
  const cj = Math.round(p.z / CELL)
  for (const reach of [1, 2, 4]) {
    const out: [number, number][] = []
    for (let i = ci - reach; i <= ci + reach; i++)
      for (let j = cj - reach; j <= cj + reach; j++) if (free(i, j) && segmentClear(p.x, p.z, i * CELL, j * CELL, R - 0.04)) out.push([i, j])
    if (out.length) return out
  }
  return []
}

/** Whether the squares of `ends` lie in a small place with no way out that does not hold any of `starts`. */
function shutIn(ends: Set<number>, starts: Set<number>): boolean {
  const seen = new Set(ends)
  const queue = [...ends]
  for (let q = 0; q < queue.length; q++) {
    if (starts.has(queue[q]) || queue.length > SHUT) return false
    const i = Math.floor(queue[q] / N) - N / 2
    const j = (queue[q] % N) - N / 2
    for (let s = 0; s < 4; s++) {
      const n = key(i + STEPS[s][0], j + STEPS[s][1])
      if (seen.has(n) || !free(i + STEPS[s][0], j + STEPS[s][1])) continue
      seen.add(n)
      queue.push(n)
    }
  }
  return true
}

/** The way from `from` to `to`, or null when one stands where no step is possible. */
export function findWay(from: P2, to: P2): Way | null {
  const at = resolveCircle(to.x, to.z, R + 0.02)
  const goal = { x: at.x, z: at.z }
  if (segmentClear(from.x, from.z, goal.x, goal.z, R - 0.04)) return { path: [goal], whole: true }

  const ends = new Set(around(goal).map(([i, j]) => key(i, j)))
  const gi = goal.x / CELL
  const gj = goal.z / CELL
  const guess = (i: number, j: number) => {
    const dx = Math.abs(i - gi)
    const dz = Math.abs(j - gj)
    // a little over the true distance: far fewer squares looked at, and the string is pulled tight afterwards anyway
    return 1.2 * (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz))
  }
  const cost = new Map<number, number>()
  const back = new Map<number, number>()
  const done = new Set<number>()
  const heap = new Heap()
  const starts = around(from)
  const most = shutIn(ends, new Set(starts.map(([i, j]) => key(i, j)))) ? MOST_SHUT : MOST
  for (const [i, j] of starts) {
    const g = Math.hypot(i - from.x / CELL, j - from.z / CELL)
    cost.set(key(i, j), g)
    heap.push(key(i, j), g + guess(i, j))
  }
  if (!heap.size) return null
  let end = -1
  let best = -1
  let nearest = Infinity
  while (heap.size && done.size < most) {
    const k = heap.pop()
    if (done.has(k)) continue
    done.add(k)
    const i = Math.floor(k / N) - N / 2
    const j = (k % N) - N / 2
    const d = Math.hypot(i - gi, j - gj)
    if (d < nearest) {
      nearest = d
      best = k
    }
    if (ends.has(k)) {
      end = k
      break
    }
    const g = cost.get(k)!
    for (const [a, b, l] of STEPS) {
      if (!free(i + a, j + b)) continue
      // never across the corner of something
      if (a && b && (!free(i + a, j) || !free(i, j + b))) continue
      const n = key(i + a, j + b)
      if (done.has(n) || g + l >= (cost.get(n) ?? Infinity)) continue
      cost.set(n, g + l)
      back.set(n, k)
      heap.push(n, g + l + guess(i + a, j + b))
    }
  }
  const raw: P2[] = end >= 0 ? [goal] : []
  for (let k: number | undefined = end >= 0 ? end : best; k !== undefined; k = back.get(k)) raw.unshift({ x: (Math.floor(k / N) - N / 2) * CELL, z: ((k % N) - N / 2) * CELL })
  // pull the string tight: from each corner, the farthest point that can be reached straight
  const path: P2[] = []
  let a = from
  for (let i = 0; i < raw.length; ) {
    let far = i
    for (let j = i + 1; j < raw.length; j++) {
      const last = j === raw.length - 1 && end >= 0
      if (segmentClear(a.x, a.z, raw[j].x, raw[j].z, last || a === from ? R - 0.04 : R + 0.02)) far = j
      else if (j - far > 12) break
    }
    path.push(raw[far])
    a = raw[far]
    i = far + 1
  }
  return { path, whole: end >= 0 }
}
