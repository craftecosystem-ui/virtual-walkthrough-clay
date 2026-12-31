/**
 * Where the large files are asked for first: in our own store, by their full address. The site's host brings a visitor in India 12 to 23 million bits a second on a line of 70, the store all of it (measured 30 December 2026).
 * Everywhere in the museum a file keeps the name it has on the site (/models/…); only here, where it is asked for, does it get its other address. The site has every one of these files as well: what the store does not give comes
 * from there. A folder there is named by what is in it, so a file never changes behind its address. Without FILES_AT in the build everything comes from the site.
 *
 * A slow line is not a dead store: the store counts as gone only when nothing of any file has come for a while AND a small question of its own stays without an answer too. Until then what has been begun is waited for, never begun a
 * second time at the site. Only a few files share the line, so that each of them moves; the others wait here, unasked, those that the scene waits for first.
 */
import { FAR_FILES } from '../config/farFiles.generated'

let told = ''
try { told = process.env.NEXT_PUBLIC_FILES_AT ?? '' } catch { /* a page that no build has written into */ }

/** Files at a time; and while the museum is being made ready: the page then stands still for seconds and cannot ask for the next file, and with few under way the line would lie idle. */
export const AT_ONCE = 6
export const AT_FIRST = 20
/** So long nothing more is asked of a store that is gone, in milliseconds. */
const REST = 300000
/** Looks, a quarter of a second apart, without a byte of any file from there: then the store is asked whether it is alive. Looks and not the clock: while the page is busy neither looks nor bytes come. */
const LOOKS = 20
const LOOK_MS = 250
/** Looks that small question has for its answer: on a full line it waits behind what is under way. */
const ANSWER = 32
/** Looks without a byte of any file at all while the store lives (a minute): then what is under way has been lost, as when a browser closes the service worker that passed it on. While others still come a file only waits its turn. */
const STUCK = 240

/** `head`: the scene waits for this file, it goes before those that are only fetched ahead. */
export interface How { head?: boolean }

export class Far {
  private until = -Infinity
  /** Goes up with every piece of any file that comes from there. */
  private heard = 0
  /** Files that broke off since one last came whole. More of them than are under way at once, which one hiccup of the line breaks off together: the store answers and is of no use all the same. */
  private broken = 0
  /** Files that may be under way at a time. */
  limit = AT_ONCE
  private asking: Promise<boolean> | null = null
  private under = 0
  private waiting: { go: () => void; head: boolean }[] = []
  /** What is under way, so that nobody asks for the same file beside it; and files that came only when asked for past the service worker, which are kept under that address. */
  private running = new Map<string, Promise<number>>()
  private past = new Set<string>()
  /** What has come whole, by its length. */
  private whole = new Map<string, number>()
  constructor(private at: string, private files: Record<string, string> = FAR_FILES, private now: () => number = () => performance.now(), private look = LOOK_MS) {}
  /** Pieces that have come from there so far, of whatever file. */
  get pieces() { return this.heard }
  private resting = () => this.now() < this.until
  /** The address to try first, or nothing where that is the site's own. */
  of(url: string): string | null {
    return this.at && Object.hasOwn(this.files, url) && !this.resting() ? `${this.at}/${this.files[url]}${url}` : null
  }
  /** Whether the store answers a question so small that no line is too slow for it; what comes of any file meanwhile is an answer too. If not, it is left alone for a while. */
  alive(address: string): Promise<boolean> {
    return (this.asking ??= (async () => {
      const stop = new AbortController(), since = this.heard
      let looks = 0, bell: ReturnType<typeof setInterval> | undefined
      const lives = await Promise.race([
        // neither a service worker nor the browser's own store answers for it
        fetch(address, { method: 'HEAD', cache: 'no-store', signal: stop.signal }).then((r) => r.status < 500, () => false),
        new Promise<boolean>((ok) => { bell = setInterval(() => (this.heard !== since ? ok(true) : ++looks >= ANSWER && ok(false)), this.look) }),
      ])
      clearInterval(bell)
      stop.abort()
      if (!lives) this.until = this.now() + REST
      return lives
    })().finally(() => { this.asking = null }))
  }
  private async turn(head: boolean) {
    if (this.under < this.limit) { this.under++; return }
    await new Promise<void>((go) => {
      const k = head ? this.waiting.findIndex((w) => !w.head) : -1
      this.waiting.splice(k < 0 ? this.waiting.length : k, 0, { go, head })
    })
  }
  private leave() {
    // fewer may be under way than before
    const next = this.under > this.limit ? undefined : this.waiting.shift()
    if (next) next.go()
    else this.under--
  }
  /** Reads a file from there to its end, or fails: then the site has it. What is under way already is waited for and not asked for beside it; `piece` then hears of it at the end, or (`head`) reads it from the browser's own store. */
  async read(address: string, piece: (b: Uint8Array<ArrayBuffer> | null, soFar: number) => void, { head = false }: How = {}): Promise<number> {
    for (;;) {
      // fetched ahead only: whoever needs it will find it in the browser's own store
      const there = head ? undefined : (await this.running.get(address)) ?? this.whole.get(address)
      if (there !== undefined) { piece(null, there); return there }
      if (head) await this.running.get(address)
      await this.turn(head)
      // begun or brought by somebody else while this one waited
      if (!this.running.has(address) && (head || !this.whole.has(address))) break
      this.leave()
    }
    const mine = (async () => {
      try {
        if (this.resting()) throw new Error(`${address}: the store is left alone`)
        const n = await this.fetched(address, piece)
        this.whole.set(address, n)
        return n
      } finally { this.running.delete(address); this.leave() }
    })()
    this.running.set(address, mine)
    return mine
  }
  private async fetched(address: string, piece: (b: Uint8Array<ArrayBuffer>, soFar: number) => void): Promise<number> {
    const again = `${address}?again=1`
    if (this.past.has(address)) return this.once(again, piece)
    try { return await this.once(address, piece) } catch (e) {
      // one file that is not there says nothing of the others
      if ((e as { status?: number }).status) throw e
      if (this.resting() || !(await this.alive(address))) throw e
    }
    // the store lives and this download was lost on the way: once more from there, past the service worker (public/sw.js)
    const n = await this.once(again, piece)
    this.past.add(address)
    return n
  }
  private async once(address: string, piece: (b: Uint8Array<ArrayBuffer>, soFar: number) => void): Promise<number> {
    const stop = new AbortController()
    let since = this.heard, looks = 0
    const bell = setInterval(() => {
      if (since !== this.heard) { since = this.heard; looks = 0 } else if (++looks >= STUCK) stop.abort(new Error(`${address} has stopped`))
      else if (looks % LOOKS === 0) void this.alive(address).then((yes) => yes || stop.abort(new Error(`${address} went silent`)))
    }, this.look)
    const over = new Promise<never>((_, no) => stop.signal.addEventListener('abort', () => no(stop.signal.reason), { once: true }))
    over.catch(() => {})
    try {
      const r = await Promise.race([fetch(address, { signal: stop.signal }), over])
      if (r.status >= 400 && r.status < 500) throw Object.assign(new Error(`${address} answers ${r.status}`), { status: r.status })
      if (!r.ok || !r.body) throw new Error(`${address} answers ${r.status}`)
      this.heard++
      const whole = Number(r.headers.get('content-length')) || 0, from = r.body.getReader()
      let n = 0
      for (;;) {
        const { done, value } = await Promise.race([from.read(), over])
        if (done) break
        this.heard++
        piece(value, (n += value.byteLength))
      }
      if (n < whole) throw new Error(`${address} broke off at ${n} of ${whole}`)
      this.broken = 0
      return n
    } catch (e) {
      stop.abort()
      if (!(e as { status?: number }).status && ++this.broken >= this.limit + 2) { this.until = this.now() + REST; this.broken = 0 }
      throw e
    } finally { clearInterval(bell) }
  }
  async blob(address: string, soFar?: (n: number) => void): Promise<Blob> {
    let pieces: Uint8Array<ArrayBuffer>[] = []
    await this.read(address, (b, n) => {
      if (!b) return
      // from the beginning again
      if (n === b.byteLength) pieces = []
      pieces.push(b)
      soFar?.(n)
    }, { head: true })
    return new Blob(pieces, address.endsWith('.webp') ? { type: 'image/webp' } : undefined)
  }
}
export const far = new Far(told)
/** The store's own address, for the page to join it before the museum asks for anything. */
export const farHost = /^https?:\/\/[^/]+/.exec(told)?.[0]
