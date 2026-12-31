/**
 * A line held back, for measuring how somebody comes in: `50` lets so many megabits a second pass for everything the browser asks for, `70/16` is a line of 70 on which the site's own host brings 16, 0 takes it as it comes.
 * A live address is reached through a small door for the browser (`args`). A build served on this machine is asked for by another address (`base`): the door packs models for the way with brotli, as the live host does, and plays our
 * store (PLAYED) as another host. CDN=refuse, hang or missing: the store lets nobody in, says nothing for ever, or has not one of the files; CDN=half: every file of it breaks off in the middle. `asked` counts files and bytes by where they came from.
 */
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { promisify } from 'node:util'
import zlib from 'node:zlib'

const squeeze = promisify(zlib.brotliCompress), PACKS = /\.(glb|json|js|css|svg)$/, wait = (ms) => new Promise((k) => setTimeout(k, ms))
const pack = (b) => squeeze(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }), TYPES = { glb: 'model/gltf-binary', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4' }
/** Where a build must be told the store is (FILES_AT, scripts/deploy/files.mjs) for this door to play it. */
export const PLAYED = 'http://127.0.0.1:3998/clay/assets'

export async function slow(line, base, port = 3998, files = 'public') {
  const [all, site] = String(line).split('/').map(Number), here = new URL(base), cut = process.env.CDN ?? '', asked = { store: 0, storeBytes: 0, turnedAway: 0, site: 0, siteBytes: 0 }, sockets = new Set()
  const pipe = (megabits) => { const rate = (megabits * 1e6) / 8; let due = 0; return async (n) => { if (!rate) return; const now = performance.now(); due = Math.max(due, now - 60 /* a clock that rings late does not make the line slower */) + (n / rate) * 1000; if (due > now + 2) await wait(due - now) } }, whole = pipe(all), own = pipe(site || 0)
  const send = async (b, to, far = false) => {
    to.setMaxListeners(0)
    for (let i = 0; i < b.length && !to.destroyed; i += 16384) {
      const k = b.subarray(i, i + 16384); if (!far) await own(k.length); await whole(k.length); asked[far ? 'storeBytes' : 'siteBytes'] += k.length
      if (!to.destroyed && !to.write(k)) await new Promise((ok) => { const go = () => { to.off('drain', go); to.off('close', go); ok() }; to.on('drain', go); to.on('close', go) })
    }
  }
  if (here.protocol === 'http:') {
    const packed = new Map()
    const store = async (q, r) => {
      const m = /^\/clay\/assets\/[0-9a-f]{12}(\/[\w./-]+)$/.exec(q.url.split('?')[0]), f = m && path.join(files, m[1]), open = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Length,Content-Range,Accept-Ranges,ETag' }
      if (q.method === 'HEAD') asked.probes = (asked.probes ?? 0) + 1; else if (cut && cut !== 'half') asked.turnedAway++; else asked.store++
      if (cut === 'refuse') return q.socket.destroy(); if (cut === 'hang') return; if (cut === 'missing' || !f || !fs.existsSync(f)) { r.writeHead(403, open); return r.end() }
      const b = await fs.promises.readFile(f), part = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ''), from = part ? +part[1] : 0, to = part?.[2] ? +part[2] : b.length - 1, give = b.subarray(from, to + 1)
      r.writeHead(part ? 206 : 200, { ...open, 'content-type': TYPES[path.extname(f).slice(1)] ?? 'application/octet-stream', 'content-length': give.length, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', ...(part ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) })
      if (q.method === 'HEAD') return r.end()
      if (cut === 'half') { await send(give.subarray(0, give.length / 2), r, true); return r.destroy() }
      await send(give, r, true); r.end()
    }
    const door = http.createServer((q, r) => {
      if (q.url.startsWith('/clay/assets/')) return void store(q, r).catch(() => r.destroy())
      asked.site++
      const u = http.request({ host: here.hostname, port: here.port || 80, path: q.url, method: q.method, headers: { ...q.headers, 'accept-encoding': 'identity' } }, async (a) => {
        const h = { ...a.headers }, k = q.url.split('?')[0]
        if (q.method !== 'GET' || a.statusCode !== 200 || !PACKS.test(k)) { r.writeHead(a.statusCode, h); for await (const b of a) await send(b, r); return r.end() }
        if (!packed.has(k)) { const l = []; for await (const b of a) l.push(b); packed.set(k, pack(Buffer.concat(l))) } else a.resume()
        const b = await packed.get(k); delete h['transfer-encoding']; r.writeHead(200, { ...h, 'content-encoding': 'br', 'content-length': b.length }); await send(b, r); r.end()
      })
      u.on('error', () => r.destroy()); q.pipe(u)
    })
    door.on('connection', (c) => { sockets.add(c); c.on('close', () => sockets.delete(c)) }); await new Promise((k) => door.listen(port, k))
    return { base: `http://localhost:${port}`, args: [], asked, close: () => { door.close(); for (const c of sockets) c.destroy() } }
  }
  const door = net.createServer((c) => {
    sockets.add(c); c.on('close', () => sockets.delete(c)); c.on('error', () => {})
    c.once('data', (d) => {
      const m = /^CONNECT ([^:]+):(\d+)/.exec(d.toString('latin1')); if (!m) return c.end()
      const far = m[1] !== here.hostname, u = net.connect(+m[2], m[1], () => { c.write('HTTP/1.1 200 OK\r\n\r\n'); c.pipe(u) })
      u.on('error', () => c.destroy()); c.on('close', () => u.destroy()); u.on('end', () => c.end()); u.on('data', async (b) => { u.pause(); await send(b, c, far); u.resume() })
    })
  })
  await new Promise((k) => door.listen(port, '127.0.0.1', k))
  return { base, args: [`--proxy-server=http://127.0.0.1:${port}`], asked, close: () => { door.close(); for (const c of sockets) c.destroy() } }
}
