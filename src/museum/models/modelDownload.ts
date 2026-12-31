/**
 * The museum's models, downloaded from the moment the loading screen is up: the workshop team's own pieces and every scan
 * the scene names, both levels of detail. Only the bytes are fetched here, into the browser's cache (public/sw.js and the
 * cache headers): the pieces are decoded and compiled as the visit goes on (models/teamPiece.tsx, models/sourcedModel.tsx),
 * without waiting for the network.
 *
 * What can be seen first comes first, and the door does not wait for the rest: it opens as soon as every file still to come
 * will be here before anybody who goes in at once, at the briskest pace, could see into its room (navigation/soonest.ts). On a
 * quick line that is after the forecourt's own few files, on a slow one later. Whoever does not walk but is taken to a
 * room (the map, a link, the tour) waits behind the veil until it is here (`roomHere`, ui/Minimap.tsx `travel`).
 *
 * On the Low level, and when the visitor's browser asks to save data, only the team's pieces: the scans come room by room.
 * The door is never held by a failure: a failed file is passed over, a stall (STALL_MS without a byte) or a very slow
 * line (HARD_MS) opens it, and so does the visitor (`skipDownloads`). What is left goes on downloading behind the visit.
 */
import { create } from 'zustand'
import type { ZoneId } from '../config/layout'
import { SCENE_OBJECTS, TEAM_MODEL_DIR } from '../config/objects'
import { MODEL_SIZES } from '../config/modelSizes.generated'
import { SOURCED_REGISTRY } from '../config/sourcedRegistry.generated'
import type { QualityTier } from '../config/quality'
import { soonest } from '../navigation/soonest'
import { drawnFrom } from '../navigation/zoneSets'
import { AT_ONCE, far } from '../utils/far'

const STALL_MS = 30000
const HARD_MS = 240000
/** Seconds a file must be here before its room can be seen: a scan is then decoded, a piece of the team's put on the graphics card. */
const AHEAD = 1.5
const AHEAD_TEAM = 4
/** The line is trusted for so much of what it has shown, once it has brought this many bytes. */
const TRUST = 0.8
const PROOF = 1.5e6
/** Looks (a quarter of a second each) in which the page was free, before what came in them counts as the line's own speed; and those left out after a halt, when all that had piled up comes at once. */
const CLEAR = 12
const SETTLE = 4

export interface DownloadState {
  total: number
  done: number
  failed: number
  bytes: number
  /** How far it is to the door, 0 to 1; never goes back. */
  share: number
  /** The door need not wait: all is here or will be in time, or it was given up on, or skipped. */
  settled: boolean
}

export const useModelDownload = create<DownloadState>(() => ({ total: 0, done: 0, failed: 0, bytes: 0, share: 0, settled: false }))

export interface ModelFile {
  url: string
  /** Bytes. */
  size: number
  zones: Set<ZoneId>
  /** Seconds after the door opens by which it must be here; 0: before. */
  due: number
}

/** When a file has to be begun: a large one, which shares the line with others, well before it is due. */
const begin = (f: ModelFile) => f.due && Math.max(0.01, f.due - f.size / 3e6)

/** The files to fetch for a level, what can be seen first from where the visit starts at the head. */
export function modelFiles(tier: QualityTier, start: { x: number; z: number }, objects = SCENE_OBJECTS): ModelFile[] {
  const seen = soonest(start), files = new Map<string, ModelFile & { d: number }>()
  for (const o of objects) {
    const team = !!o.model?.startsWith(TEAM_MODEL_DIR)
    const e = tier !== 'low' && o.kind === 'sourced-model' && typeof o.props?.slug === 'string' ? SOURCED_REGISTRY[o.props.slug] : undefined
    const zone = o.zone as ZoneId, d = Math.hypot(o.position[0] - start.x, o.position[2] - start.z), due = Math.max(0, seen(zone) - (team ? AHEAD_TEAM : AHEAD))
    for (const url of team ? [o.model!] : e ? [e.lod1, e.url] : []) {
      if (!url) continue
      const f = files.get(url)
      if (!f) files.set(url, { url, size: MODEL_SIZES[url] ?? 1e6, zones: new Set([zone]), due, d })
      else {
        f.zones.add(zone)
        f.due = Math.min(f.due, due)
        f.d = Math.min(f.d, d)
      }
    }
  }
  return [...files.values()].sort((a, b) => begin(a) - begin(b) || a.d - b.d).map(({ url, size, zones, due }) => ({ url, size, zones, due }))
}

/**
 * Seconds until the door may open: from then on every file is here when it is due. They come in this order, `atOnce` at a time
 * that share the line, `rate` bytes a second, evenly: a large file among small ones takes far longer than its own bytes would.
 */
export function doorWait(left: readonly { bytes: number; due: number }[], rate: number, atOnce = AT_ONCE): number {
  let t = 0, wait = 0, next = 0
  let coming: { bytes: number; due: number }[] = []
  for (;;) {
    while (coming.length < atOnce && next < left.length) coming.push({ ...left[next++] })
    if (!coming.length) return wait
    const least = Math.min(...coming.map((f) => f.bytes))
    t += (least * coming.length) / rate
    for (const f of coming) if ((f.bytes -= least) <= 0) wait = Math.max(wait, t - f.due)
    coming = coming.filter((f) => f.bytes > 0)
  }
}

/**
 * How fast the line is, in bytes a second. While the page builds the first room it takes in little, however fast the line: over
 * the whole wait that would make a quick line look slow. So what came in the last seconds counts, if the page was free in them.
 */
export class Pace {
  private marks: { at: number; bytes: number }[] = []
  private first: { at: number; bytes: number } | null = null
  private skip = 0
  /** `at` in ms, `bytes` all that has come by then. */
  look(at: number, bytes: number): number {
    const last = this.marks.at(-1)
    if (last && at - last.at > 500) { this.marks = []; this.skip = SETTLE }
    if (this.skip > 0) { this.skip--; this.marks = [] }
    this.marks.push({ at, bytes })
    if (this.marks.length > 2 * CLEAR) this.marks.shift()
    if (!this.first && bytes > 0) this.first = { at, bytes: 0 }
    const over = (a: { at: number; bytes: number } | null | undefined) => (a && at > a.at ? ((bytes - a.bytes) * 1000) / (at - a.at) : 0)
    return Math.max(over(this.first), this.marks.length > CLEAR ? over(this.marks[0]) : 0)
  }
}

const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

let begun = false
let files: ModelFile[] = []
let queue: ModelFile[] = []
/** Every file that is here, or was given up on. */
const here = new Set<string>()

/** Whether a file's bytes are here (or it failed: whoever wants it asks for it then). */
export const isHere = (url: string) => here.has(url)
const seenAt = (x: number, z: number) => {
  const zones = drawnFrom(x, z)
  return (f: ModelFile) => [...f.zones].some((q) => zones.has(q))
}
/** What is downloaded ahead for the rooms drawn from a place and has not come yet. */
export const missingAt = (x: number, z: number) => files.filter((f) => !here.has(f.url)).filter(seenAt(x, z)).map((f) => f.url)
export const roomHere = (x: number, z: number) => missingAt(x, z).length === 0
/** What is seen from a place is fetched next: somebody is being taken there. */
export function bringFirst(x: number, z: number) {
  const wanted = seenAt(x, z)
  queue = [...queue.filter(wanted), ...queue.filter((f) => !wanted(f))]
}

/** Starts once; later calls (a change of level, a remount) do nothing. */
export function startModelDownload(tier: QualityTier, start: { x: number; z: number }) {
  if (begun) return
  files = modelFiles(savesData() ? 'low' : tier, start)
  if (!files.length) return useModelDownload.setState({ settled: true, share: 1 })
  begun = true
  const set = useModelDownload.setState
  const get = useModelDownload.getState
  set({ total: files.length, settled: false })

  let last = performance.now()
  const pace = new Pace()
  const got = new Map<string, number>()

  const fetchOne = async ({ url }: ModelFile) => {
    const came = (n: number) => {
      got.set(url, n)
      last = performance.now()
    }
    try {
      // from our store, where the loaders will ask for it too (utils/again.ts), else from the site
      const there = far.of(url)
      let n = there ? await far.read(there, (_, soFar) => came(soFar)).catch(() => 0) : 0
      if (!n) {
        const r = await fetch(url)
        if (!r.ok) throw new Error(`${r.status}`)
        const reader = r.body?.getReader()
        while (reader) {
          const { done, value } = await reader.read()
          if (done) break
          came((n += value.byteLength))
        }
      }
      here.add(url)
      set({ done: get().done + 1 })
    } catch (e) {
      console.warn(`[museum] a model could not be downloaded ahead: ${url}`, e)
      // passed over: it does not hold the door
      here.add(url)
      set({ failed: get().failed + 1 })
    }
  }
  queue = [...files]
  const lane = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) await fetchOne(f)
  }
  for (let i = 0; i < AT_ONCE; i++) void lane()

  const began = performance.now()
  let tick = began
  let pieces = far.pieces
  const id = setInterval(() => {
    const now = performance.now()
    // a late tick means the page was busy, not that the line stalled
    if (now - tick > 1000) last += now - tick
    tick = now
    // the line is busy with what the scene itself waits for
    if (pieces !== far.pieces) last = now
    pieces = far.pieces
    let bytes = 0
    for (const n of got.values()) bytes += n
    const left = files.filter((f) => !here.has(f.url)).map((f) => ({ bytes: Math.max(0, f.size - (got.get(f.url) ?? 0)), due: f.due }))
    const rate = TRUST * pace.look(now, bytes)
    const wait = !left.length ? 0 : bytes < PROOF || !rate ? Infinity : doorWait(left, rate)
    const s = (now - began) / 1000
    set({
      bytes,
      share: Math.max(get().share, s / (s + wait)),
      settled: get().settled || wait <= 0 || now - last > STALL_MS || now - began > HARD_MS,
    })
    if (!left.length) clearInterval(id)
  }, 250)
}
