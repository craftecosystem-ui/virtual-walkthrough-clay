/**
 * On foot from the start through the entrance door into the court, as whoever does not use the map: how long is the longest halt, where, and are the graphics kept?
 *   node scripts/look/foot.mjs <address> [tier] [line, see slow.mjs] [visits] [name] [jump]
 * With `jump` it is in the court 6 s after going in, as by the map, before the court has been made ready. Afterwards both go on to the podiums and the Wine Hall. It ends with an error when `name` begins with "new" and the graphics were lost or the visit did not end.
 * `veilSeconds`: how long the veil of that jump stayed (a build without it is put there at once).
 * Walks with the arrow key at the briskest pace, stands in the court for 40 s, then turns round once. `halts`: [ms, seconds after going in, how far north (z)].
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pp from 'puppeteer-core'
import { slow } from './slow.mjs'

const [at, tier = 'high', megabits = '70/16', visits = '1', name = 'new', how = 'foot'] = process.argv.slice(2), ROOMS = [[11.6, 4.6, 100, -6], [-16.6, -8.6, 262, -4]], wait = (ms) => new Promise((k) => setTimeout(k, ms))
let red = 0
fs.mkdirSync('foot-pictures', { recursive: true })
for (let v = 1; v <= +visits; v++) {
  const line = await slow(megabits, at), b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'clay-')), protocolTimeout: 900000, defaultViewport: { width: 1536, height: 730 }, args: ['--mute-audio', '--no-sandbox', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache', ...line.args] })
  const p = await b.newPage(), t0 = Date.now()
  await p.evaluateOnNewDocument(() => { const w = (window.__foot = { in: 0, lost: null, halts: [], court: null }); let was = 0
    addEventListener('webglcontextlost', () => { w.lost ??= w.in ? Math.round((performance.now() - w.in) / 1000) : -1 }, true)
    const f = (t) => { if (w.in) { const z = window.__museum.visitor.z; if (z < 12) w.court ??= Math.round((t - w.in) / 1000); if (was && t - was > 100) w.halts.push([Math.round(t - was), +((was - w.in) / 1000).toFixed(1), Math.round(z)]); was = t } requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await p.goto(`${line.base}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  let open = false; while (!open && Date.now() - t0 < 330000) { await wait(500); open = await Promise.race([p.evaluate(() => { const s = window.__museum?.store.getState(); return !!s?.sceneCompiled && s.phase !== 'loading' }).catch(() => false), wait(30000)]) }
  const door = Math.round((Date.now() - t0) / 1000)
  await p.evaluate(() => { const s = window.__museum.store.getState(); window.__foot.in = performance.now(); s.setPhase('entered'); s.setTimeOfDay('midday'); document.activeElement?.blur?.() })
  const z = () => Promise.race([p.evaluate(() => window.__museum.visitor.z).catch(() => null), wait(40000).then(() => null)])
  if (how === 'jump') { await wait(6000); await p.evaluate(() => { const m = window.__museum, w = window.__foot, go = () => m.teleport(0, 9.5, 0, 2), t = performance.now(); if (!m.travel) return go()
    m.travel(go); let down = false; const look = setInterval(() => { const on = !!document.querySelector('.ui-fade.is-on'); if (on) down = true; else if (down) { w.veil = +((performance.now() - t) / 1000).toFixed(1); clearInterval(look) } }, 50) }) } else {
  await p.keyboard.down('Shift')
  for (const t = Date.now(); Date.now() - t < 90000; ) { await p.keyboard.down('ArrowUp'); await wait(300); const n = await z(); if (n !== null && n < 9.5) break }
  await p.keyboard.up('ArrowUp'); await p.keyboard.up('Shift')
  }
  await wait(40000)
  await p.keyboard.down('ArrowLeft').catch(() => {}); await wait(6000); await p.keyboard.up('ArrowLeft').catch(() => {})
  await wait(3000)
  for (const room of ROOMS) { await Promise.race([p.evaluate((q) => window.__museum.teleport(...q), room).catch(() => {}), wait(40000)]); await wait(20000) }
  const r = await Promise.race([p.evaluate(() => { const w = window.__foot; return { lostAfter: w.lost, veilSeconds: w.veil ?? null, courtAfter: w.court, at: Math.round(window.__museum.visitor.z), halts: w.halts.sort((a, b) => b[0] - a[0]).slice(0, 8), over100: w.halts.length, sum: Math.round(w.halts.reduce((n, h) => n + h[0], 0) / 100) / 10, tier: window.__museum.store.getState().tier } }).catch((e) => ({ error: e.message })), wait(60000).then(() => ({ error: 'no answer' }))])
  if (/^new/.test(name) && (!r || r.error || r.lostAfter !== null || !open)) red = 1
  console.log(JSON.stringify({ name: how, of: name, tier, visit: v, door, ...r }))
  // and a look at the wall where a shelf once hung in the middle of a panel
  if (r && !r.error) for (const [side, x, z, look] of [['front', -3.71, -11.41, 342], ['side', -5.4, -10.15, 332]]) {
    await Promise.race([(async () => { await p.evaluate((q) => window.__museum.teleport(...q, 0), [x, z, look]); await wait(9000); await p.screenshot({ path: `foot-pictures/gallery-c-${side}-${name}-${how}.jpg`, quality: 85 }) })().catch(() => {}), wait(40000)])
  }
  await Promise.race([b.close(), wait(8000)]); line.close()
}
process.exit(red)
