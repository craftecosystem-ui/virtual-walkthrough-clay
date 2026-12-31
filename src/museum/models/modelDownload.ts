/**
 * The museum's models, downloaded from the moment the loading screen is up: the workshop team's own pieces and every scan
 * the scene names, both levels of detail. Only the bytes are fetched here, into the browser's cache (public/sw.js and the
 * cache headers): the pieces are decoded and compiled as the visit goes on (models/teamPiece.tsx, models/sourcedModel.tsx),
 * without waiting for the network.
 *
 * What can be seen first comes first, and the door does not wait for the rest: it opens as soon as every file still to come
 * will be here before anybody who goes in at once, at the briskest pace, could see into its room (navigation/soonest.ts). On a
 * quick line that is after the forecourt's own few files, on a slow one later. Whoever does not walk but is taken to a
 * room (the map, a link, the tour) waits behind the veil until it is here (`awaitedAt`, ui/Minimap.tsx `travel`).
 *
 * On a slow line a file that would keep the line to itself for long (two figures of the team's) comes after the small ones, and
 * whoever is in keeps the line for the room they are in (`nextFile`, `mayBegin`).
 *
 * On the Low level, and when the visitor's browser asks to save data, only the team's pieces: the scans come room by room.
 * The door is not held by a failure: a failed file is passed over, and when nothing at all comes any more the opening screen opens
 * without the rest (ui/EntryScreen.tsx); so does the visitor who will not wait (`skipDownloads`). But as long as anything comes, however
 * slowly, it stays shut until the rest will be in time. What is left then goes on downloading behind the visit.
 */
import { create } from 'zustand'
import { zoneAt, type ZoneId } from '../config/layout'
import { SCENE_OBJECTS } from '../config/objects'
import { MODEL_SIZES } from '../config/modelSizes.generated'
import { SOURCED_REGISTRY } from '../config/sourcedRegistry.generated'
import type { QualityTier } from '../config/quality'
import { soonest } from '../navigation/soonest'
import { drawnFrom } from '../navigation/zoneSets'
import { AT_ONCE, far } from '../utils/far'
import { isTeamModel, teamFile } from './teamFile'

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
  /** The door need not wait: all is here or will be in time, or the visitor would not wait. */
  settled: boolean
  /** The visitor would not wait: they go in by themselves as soon as the first room stands (ui/EntryScreen.tsx). */
  skipped: boolean
}

export const useModelDownload = create<DownloadState>(() => ({ total: 0, done: 0, failed: 0, bytes: 0, share: 0, settled: false, skipped: false }))

/** Go in without waiting for the downloads: they carry on, few at a time, so that the room one walks into can come before the rest. */
export function skipDownloads() {
  far.limit = AT_ONCE
  useModelDownload.setState({ settled: true, skipped: true })
}

export interface ModelFile {
  url: string
  /** Bytes. */
  size: number
  zones: Set<ZoneId>
  /** Seconds after the door opens by which it must be here; 0: before. */
  due: number
  /** Where its works stand. */
  spots: { x: number; z: number }[]
}

/** When a file has to be begun: a large one, which shares the line with others, well before it is due. */
const begin = (f: ModelFile) => f.due && Math.max(0.01, f.due - f.size / 3e6)

/** The files to fetch for a level, what can be seen first from where the visit starts at the head: the team's pieces, and the scans but on Low or where data is to be saved. */
export function modelFiles(tier: QualityTier, start: { x: number; z: number }, objects = SCENE_OBJECTS, scans = tier !== 'low'): ModelFile[] {
  const seen = soonest(start), files = new Map<string, ModelFile & { d: number }>()
  for (const o of objects) {
    const team = isTeamModel(o.model) ? teamFile(o.model, tier) : null
    const e = scans && o.kind === 'sourced-model' && typeof o.props?.slug === 'string' ? SOURCED_REGISTRY[o.props.slug] : undefined
    const zone = o.zone as ZoneId, d = Math.hypot(o.position[0] - start.x, o.position[2] - start.z), due = Math.max(0, seen(zone) - (team ? AHEAD_TEAM : AHEAD))
    for (const url of team ? [team] : e ? [e.lod1, e.url] : []) {
      if (!url) continue
      const f = files.get(url), spot = { x: o.position[0], z: o.position[2] }
      if (!f) files.set(url, { url, size: MODEL_SIZES[url] ?? 1e6, zones: new Set([zone]), due, d, spots: [spot] })
      else {
        f.spots.push(spot)
        f.zones.add(zone)
        f.due = Math.min(f.due, due)
        f.d = Math.min(f.d, d)
      }
    }
  }
  return [...files.values()].sort((a, b) => begin(a) - begin(b) || a.d - b.d).map(({ url, size, zones, due, spots }) => ({ url, size, zones, due, spots }))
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
  private skip = SETTLE
  /** `began`: when the first file was asked for, in ms. Not when the first byte was seen: a page that stood still till then sees megabytes at once. */
  constructor(private began: number) {}
  /** `at` in ms, `bytes` all that has come by then. */
  look(at: number, bytes: number): number {
    const last = this.marks.at(-1)
    if (last && at - last.at > 500) { this.marks = []; this.skip = SETTLE }
    if (this.skip > 0) { this.skip--; this.marks = [] }
    this.marks.push({ at, bytes })
    if (this.marks.length > 2 * CLEAR) this.marks.shift()
    const over = (a: { at: number; bytes: number }) => (at > a.at ? ((bytes - a.bytes) * 1000) / (at - a.at) : 0)
    return Math.max(over({ at: this.began, bytes: 0 }), this.marks.length > CLEAR ? over(this.marks[0]) : 0)
  }
}

const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

let begun = false
let files: ModelFile[] = []
let queue: ModelFile[] = []
/** Every file that is here, or was given up on. */
const here = new Set<string>()
/** Bytes a second, as last reckoned; 0 while nobody knows. */
let rate = 0
/** Where the visitor was last taken or walked to; nobody is in yet: null. */
let place: { x: number; z: number } | null = null

/** Whether a file's bytes are here (or it failed: whoever wants it asks for it then). */
export const isHere = (url: string) => here.has(url)
const seenAt = (x: number, z: number) => {
  const zones = drawnFrom(x, z)
  return (f: ModelFile) => [...f.zones].some((q) => zones.has(q))
}
/** What is downloaded ahead for the rooms drawn from a place and has not come yet. */
export const missingAt = (x: number, z: number) => files.filter((f) => !here.has(f.url)).filter(seenAt(x, z)).map((f) => f.url)

/** A file that would keep this line to itself for longer than this comes after all the small ones, unless one stands in its room and the small ones of that room are here. */
const ALONE_S = 12
const LARGE = 5e6
export const isLarge = (bytes: number, rate: number) => bytes > LARGE && bytes > rate * ALONE_S
/** Whether a file belongs to the room of a place (outside every room: to one that is seen from there). */
const ofRoom = (x: number, z: number) => {
  const room = zoneAt(x, z)?.id
  return room ? (f: ModelFile) => f.zones.has(room) : seenAt(x, z)
}
/** What a jump waits for, of these files: the works of the room itself, not the many that are only seen from there, and not a large file on a slow line, for which the rest of the room would stand unseen. */
export const awaitedOf = (files: readonly ModelFile[], x: number, z: number, rate: number) => files.filter((f) => !isLarge(f.size, rate)).filter(ofRoom(x, z))
/** The same of what has not come yet: the veil waits for it. */
export const awaitedAt = (x: number, z: number) => awaitedOf(files.filter((f) => !here.has(f.url)), x, z, rate).map((f) => ({ url: f.url, left: toCome(f) }))
/** Whether this file is one that nobody waits for behind the veil. */
export const isLate = (url: string) => { const f = files.find((q) => q.url === url); return !!f && !here.has(url) && isLarge(f.size, rate) }
/** Whether a file belongs to rooms out of sight and has not been begun: nobody else should ask for it yet. */
export const standsBack = (url: string, x: number, z: number) => {
  const f = queue.find((q) => q.url === url)
  return !!f && !seenAt(x, z)(f)
}

const roomOf = (p: { x: number; z: number }) => zoneAt(p.x, p.z)?.id
/** The queue for somebody in a place: the works of the room they are in, then those of the rooms they see, what is quickest to come before its finer form and the nearest first; the others stay as they were. */
export function orderFor(files: readonly ModelFile[], at: { x: number; z: number }): ModelFile[] {
  const room = roomOf(at), sees = seenAt(at.x, at.z)
  const key = new Map(files.map((f, i) => {
    const rank = room && f.zones.has(room) ? 0 : sees(f) ? 1 : 2
    return [f, rank === 2 ? [2, 0, i] : [rank, f.url.includes('.lod1.') ? 0 : 1, Math.min(...f.spots.map((s) => Math.hypot(s.x - at.x, s.z - at.z)))]] as const
  }))
  return [...files].sort((a, b) => { const p = key.get(a)!, q = key.get(b)!; return p[0] - q[0] || p[1] - q[1] || p[2] - q[2] })
}
/** What is seen from a place is fetched next: somebody is being taken there. */
export function bringFirst(x: number, z: number) {
  place = { x, z }
  queue = orderFor(queue, place)
  fill()
}

/** Which file of the queue is begun next, or none for now. `room`: the room one is in, `under`: what is under way. */
export function nextFile(queue: readonly ModelFile[], rate: number, room: ZoneId | undefined, under: Iterable<ModelFile> = []): ModelFile | undefined {
  const own = (f: ModelFile) => !!room && f.zones.has(room), smallOwn = queue.find((f) => own(f) && !isLarge(f.size, rate))
  if (smallOwn) return smallOwn
  // the large work of the room one stands in has the line to itself: beside fifty works of other rooms it took almost twice as long
  if ([...under].some((f) => own(f) && isLarge(f.size, rate))) return undefined
  const large = queue.find((f) => isLarge(f.size, rate) && own(f))
  if (large && ![...under].some((f) => own(f) && !isLarge(f.size, rate))) return large
  return queue.find((f) => !isLarge(f.size, rate)) ?? queue[0]
}

/** While the museum is made ready the page stands still for seconds: more than AT_ONCE are begun as long as the line would bring all that is under way in HOLD_S. Afterwards only so many as the line brings in SOON_S, but two: whoever goes to another room must not wait for what was begun for this one. */
const HOLD_S = 20, SOON_S = 8
/** Whether one more file may be begun: `under` are under way with `bytes` still to come, on a line of `rate` bytes a second. */
export const mayBegin = (under: number, bytes: number, rate: number, limit: number) =>
  limit > AT_ONCE ? under < AT_ONCE || (under < limit && bytes < rate * HOLD_S) : under < limit && (!rate || under < 2 || bytes < rate * SOON_S)

const got = new Map<string, number>()
const under = new Set<ModelFile>()
const toCome = (f: ModelFile) => Math.max(0, f.size - (got.get(f.url) ?? 0))
let fetchOne: (f: ModelFile) => Promise<void> = async () => {}
function fill() {
  for (;;) {
    const room = place ? roomOf(place) : undefined, f = begun ? nextFile(queue, rate, room, under) : undefined
    if (!f) return
    // two of the room one is in are always under way, whatever else still is
    const first = !!room && f.zones.has(room) && under.size < far.limit && [...under].filter((u) => u.zones.has(room)).length < 2
    if (!first && !mayBegin(under.size, [...under].reduce((n, u) => n + toCome(u), 0), rate, far.limit)) return
    queue.splice(queue.indexOf(f), 1)
    under.add(f)
    void fetchOne(f).finally(() => {
      under.delete(f)
      fill()
    })
  }
}

/** Starts once; later calls (a change of level, a remount) do nothing. */
export function startModelDownload(tier: QualityTier, start: { x: number; z: number }) {
  if (begun) return
  files = modelFiles(tier, start, SCENE_OBJECTS, tier !== 'low' && !savesData())
  if (!files.length) return useModelDownload.setState({ settled: true, share: 1 })
  begun = true
  const set = useModelDownload.setState
  const get = useModelDownload.getState
  // the button may have been pressed before the scene was there
  set({ total: files.length, settled: get().skipped })

  const began = performance.now()
  const pace = new Pace(began)

  fetchOne = async ({ url }: ModelFile) => {
    const came = (n: number) => {
      got.set(url, n)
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
  fill()

  const id = setInterval(() => {
    const now = performance.now()
    let bytes = 0
    for (const n of got.values()) bytes += n
    rate = TRUST * pace.look(now, bytes)
    // in the order in which they will come
    const missing = files.filter((f) => !here.has(f.url)), left = [...missing.filter((f) => !isLarge(f.size, rate)), ...missing.filter((f) => isLarge(f.size, rate))].map((f) => ({ bytes: toCome(f), due: f.due }))
    fill()
    const wait = !left.length ? 0 : bytes < PROOF || !rate ? Infinity : doorWait(left, rate)
    const s = (now - began) / 1000
    set({
      bytes,
      share: Math.max(get().share, s / (s + wait)),
      settled: get().settled || wait <= 0,
    })
    if (!left.length) clearInterval(id)
  }, 250)
}
