/**
 * Where the large files are asked for first: in our own store, by their full address. The site's host brings a visitor in India 12 to 23 million bits a second on a line of 70, the store all of it (measured 30 December 2026).
 * Everywhere in the museum a file keeps the name it has on the site (/models/…); only here, where it is asked for, does it get its other address. The site has every one of these files as well: what the store does not give comes
 * from there, and if it does not answer at all it is left alone for a while. A folder there is named by what is in it, so a file never changes behind its address. Without FILES_AT in the build everything comes from the site.
 */
import { FAR_FILES } from '../config/farFiles.generated'

let told = ''
try { told = process.env.NEXT_PUBLIC_FILES_AT ?? '' } catch { /* a page that no build has written into */ }

/** So long nothing more is asked of a store that did not answer, in milliseconds. */
const REST = 300000
/** Looks, a quarter of a second apart, without a byte of any file from there: then it counts as silent. Looks and not the clock: while the page is busy neither looks nor bytes come. */
const LOOKS = 20
const LOOK_MS = 250

export class Far {
  private until = -Infinity
  /** Goes up with every piece of any file that comes from there: a file that waits behind others on a slow line is not silence. */
  private heard = 0
  /** Which file brought the last piece and when, and the last one before it that was another file. */
  private last = { who: '', at: -Infinity }
  private other = this.last
  /** Files that broke off or were refused since one last came whole. */
  private broken = 0
  constructor(private at: string, private files: Record<string, string> = FAR_FILES, private now: () => number = () => performance.now(), private look = LOOK_MS) {}
  /** The address to try first, or nothing where that is the site's own. */
  of(url: string): string | null {
    return this.at && Object.hasOwn(this.files, url) && this.now() >= this.until ? `${this.at}/${this.files[url]}${url}` : null
  }
  private came(who: string) {
    this.heard++
    if (who !== this.last.who) this.other = this.last
    this.last = { who, at: this.now() }
  }
  /** Whether anything (but this file) has come from there in the last seconds: then the store is alive, whatever became of one file. */
  alive(but = ''): boolean {
    return this.now() - (this.last.who === but ? this.other : this.last).at < LOOKS * LOOK_MS
  }
  /** Reads a file from there to its end, or fails at once if it breaks off or falls silent: the site has it too. */
  async read(address: string, piece: (b: Uint8Array<ArrayBuffer>, soFar: number) => void): Promise<number> {
    const stop = new AbortController()
    let since = this.heard, looks = 0, status = 0
    const bell = setInterval(() => {
      if (since !== this.heard) { since = this.heard; looks = 0 } else if (++looks >= LOOKS) stop.abort(new Error(`${address} went silent`))
    }, this.look)
    const over = new Promise<never>((_, no) => stop.signal.addEventListener('abort', () => no(stop.signal.reason), { once: true }))
    over.catch(() => {})
    try {
      const r = await Promise.race([fetch(address, { signal: stop.signal }), over])
      status = r.status
      if (r.ok) this.came(address)
      if (!r.ok || !r.body) throw new Error(`${address} answers ${r.status}`)
      const whole = Number(r.headers.get('content-length')) || 0, from = r.body.getReader()
      let n = 0
      for (;;) {
        const { done, value } = await Promise.race([from.read(), over])
        if (done) break
        this.came(address)
        piece(value, (n += value.byteLength))
      }
      if (n < whole) { status = 0; throw new Error(`${address} broke off at ${n} of ${whole}`) }
      this.broken = 0
      return n
    } catch (e) {
      // one file that is not there says nothing of the others; no answer, a broken one or silence does. While others are coming one such file is an accident, and a second is not
      if ((status < 400 || status >= 500) && (++this.broken > 1 || !this.alive(address))) { this.until = this.now() + REST; this.broken = 0 }
      throw e
    } finally { clearInterval(bell) }
  }
  async blob(address: string, soFar?: (n: number) => void): Promise<Blob> {
    const pieces: Uint8Array<ArrayBuffer>[] = []
    await this.read(address, (b, n) => { pieces.push(b); soFar?.(n) })
    return new Blob(pieces, address.endsWith('.webp') ? { type: 'image/webp' } : undefined)
  }
}
export const far = new Far(told)
/** The store's own address, for the page to join it before the museum asks for anything. */
export const farHost = /^https?:\/\/[^/]+/.exec(told)?.[0]
