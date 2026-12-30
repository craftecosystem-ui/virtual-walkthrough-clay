/**
 * The rest of the museum's models, downloaded while the loading screen is up: every scan the scene names, both levels
 * of detail (the workshop team's own pieces are counted by models/teamPiece.tsx, which also decodes them). Only the
 * bytes are fetched here, into the browser's cache (public/sw.js and the /models cache headers): the pieces still
 * decode and compile nearest first as the visit goes on (models/sourcedModel.tsx), now without waiting for the network,
 * so nothing arrives late because the line is slow.
 *
 * Not on the Low level, and not when the visitor's browser asks to save data: there, files come room by room as before.
 * The door is never held by a failure: a failed file is passed over, a stall (STALL_MS without a byte) or a very slow
 * line (HARD_MS) opens it, and so does the visitor (`skipDownloads`). What is left goes on downloading behind the visit.
 */
import { create } from 'zustand'
import { SCENE_OBJECTS } from '../config/objects'
import { MODEL_SIZES } from '../config/modelSizes.generated'
import { SOURCED_REGISTRY } from '../config/sourcedRegistry.generated'
import type { QualityTier } from '../config/quality'
import { far } from '../utils/far'

const STALL_MS = 30000
const HARD_MS = 240000
/** Files at once: enough to fill a line, few enough that the first room's own files are not starved. */
const AT_ONCE = 6

export interface DownloadState {
  total: number
  done: number
  failed: number
  bytes: number
  /** 0 until every file's size is known. */
  bytesTotal: number
  /** Nothing more to wait for: all here, given up on, or skipped. */
  settled: boolean
}

export const useModelDownload = create<DownloadState>(() => ({ total: 0, done: 0, failed: 0, bytes: 0, bytesTotal: 0, settled: false }))

/** The files to fetch for a level, those nearest to where the visit starts first. */
export function modelFiles(tier: QualityTier, start: { x: number; z: number }, objects = SCENE_OBJECTS): string[] {
  if (tier === 'low') return []
  const far = new Map<string, number>()
  const add = (url: string | undefined, d: number) => {
    if (url) far.set(url, Math.min(d, far.get(url) ?? Infinity))
  }
  for (const o of objects) {
    const d = Math.hypot(o.position[0] - start.x, o.position[2] - start.z)
    const e = o.kind === 'sourced-model' && typeof o.props?.slug === 'string' ? SOURCED_REGISTRY[o.props.slug] : undefined
    if (!e) continue
    add(e.lod1, d)
    add(e.url, d)
  }
  return [...far].sort((a, b) => a[1] - b[1]).map(([url]) => url)
}

const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

let begun = false

/** Starts once; later calls (a change of level, a remount) do nothing. */
export function startModelDownload(tier: QualityTier, start: { x: number; z: number }) {
  if (begun) return
  const files = savesData() ? [] : modelFiles(tier, start)
  if (!files.length) return useModelDownload.setState({ settled: true })
  begun = true
  const set = useModelDownload.setState
  const get = useModelDownload.getState
  set({ total: files.length, settled: false })

  let last = performance.now()
  const sizes = new Map(files.flatMap((f) => (MODEL_SIZES[f] ? [[f, MODEL_SIZES[f]] as const] : [])))
  const got = new Map<string, number>()
  const count = () => {
    let bytes = 0
    for (const n of got.values()) bytes += n
    let bytesTotal = 0
    for (const f of files) {
      const n = sizes.get(f)
      if (!n) {
        bytesTotal = 0
        break
      }
      bytesTotal += n
    }
    set({ bytes, bytesTotal })
  }

  const fetchOne = async (url: string) => {
    try {
      const came = (n: number) => {
        got.set(url, n)
        last = performance.now()
      }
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
      sizes.set(url, n)
      set({ done: get().done + 1 })
    } catch (e) {
      console.warn(`[museum] a model could not be downloaded ahead: ${url}`, e)
      // passed over: it neither holds the door nor counts in the sum
      sizes.set(url, got.get(url) ?? 1)
      set({ failed: get().failed + 1 })
    }
    if (get().done + get().failed >= files.length) set({ settled: true })
  }
  const queue = [...files]
  const lane = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) await fetchOne(u)
  }
  for (let i = 0; i < AT_ONCE; i++) void lane()
  count()

  const began = performance.now()
  let tick = began
  const id = setInterval(() => {
    count()
    const now = performance.now()
    // a late tick means the page was busy, not that the line stalled
    if (now - tick > 1000) last += now - tick
    tick = now
    if (!get().settled && (now - last > STALL_MS || now - began > HARD_MS)) set({ settled: true })
    if (get().done + get().failed >= files.length) clearInterval(id)
  }, 250)
}
