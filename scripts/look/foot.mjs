/**
 * On foot from the start through the entrance door into the court, as whoever does not use the map: how long is the longest halt, where, and are the graphics kept?
 *   node scripts/look/foot.mjs <address> [tier] [line, see slow.mjs] [visits] [name] [jump]
 * With `jump` it is in the court 6 s after going in, as by the map, before the court has been made ready. Afterwards both go on to the podiums and the Wine Hall. It ends with an error when `name` begins with "new" and the graphics were lost, the court was not reached or the visit did not end.
 * `newAtOnce`: the most programs, shapes and pictures that came to the graphics chip between two pictures, each [how many, seconds after going in, z]; `ready`: when each room was; `veils`: [from, for how long]; `held`: when the walker was held and when it went on, by turns.
 * `veilSeconds`: how long the veil of that jump stayed (a build without it is put there at once).
 * `new2`: as `new`, but the first time one is held the head is turned to and fro for three seconds; `answers`: so many pictures a second were seen then.
 * Walks as after a click on the court's floor (an older build with the arrow key at the briskest pace), stands in the court for 40 s, then turns round once. `halts`: [ms, seconds after going in, how far north (z)].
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
  await p.evaluateOnNewDocument(() => { const w = (window.__foot = { in: 0, lost: null, halts: [], court: null, veils: [], most: {}, ready: [] }); let was = 0, had = null
    addEventListener('webglcontextlost', () => { w.lost ??= w.in ? Math.round((performance.now() - w.in) / 1000) : -1 }, true)
    const f = (t) => { if (w.in) { const z = window.__museum.visitor.z; if (z < 12) w.court ??= Math.round((t - w.in) / 1000); const at = +((t - w.in) / 1000).toFixed(1), i = window.__museum.gl?.info, has = i && { programs: i.programs?.length ?? 0, shapes: i.memory.geometries, pictures: i.memory.textures }; if (had && has) for (const k in has) if (has[k] - had[k] > (w.most[k]?.[0] ?? 0)) w.most[k] = [has[k] - had[k], at, Math.round(z)]; had = has; const on = !!document.querySelector('.ui-fade.is-on'), v = w.veils.at(-1); if (on && (!v || v[1])) w.veils.push([at, 0]); if (!on && v && !v[1]) v[1] = +(at - v[0]).toFixed(1); if (was && t - was > 100) w.halts.push([Math.round(t - was), +((was - w.in) / 1000).toFixed(1), Math.round(z)]); was = t } requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await p.goto(`${line.base}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  let open = false; while (!open && Date.now() - t0 < 330000) { await wait(500); open = await Promise.race([p.evaluate(() => { const s = window.__museum?.store.getState(); return !!s?.sceneCompiled && s.phase !== 'loading' }).catch(() => false), wait(30000)]) }
  const door = Math.round((Date.now() - t0) / 1000)
  await p.evaluate(() => { const s = window.__museum.store.getState(); window.__foot.in = performance.now(); s.setPhase('entered'); s.setTimeOfDay('midday'); document.activeElement?.blur?.() })
  const z = () => Promise.race([p.evaluate(() => window.__museum.visitor.z).catch(() => null), wait(40000).then(() => null)])
  if (how === 'jump') { await wait(6000); await p.evaluate(() => { const m = window.__museum, w = window.__foot, go = () => m.teleport(0, 9.5, 0, 2), t = performance.now(); if (!m.travel) return go()
    m.travel(go); let down = false; const look = setInterval(() => { const on = !!document.querySelector('.ui-fade.is-on'); if (on) down = true; else if (down) { w.veil = +((performance.now() - t) / 1000).toFixed(1); clearInterval(look) } }, 50) }) } else {
  let turned = name !== 'new2'
  // as by a click on the court's floor, asked again when it has stopped; without the page's own way (an older build) by the key
  for (const t = Date.now(); Date.now() - t < 150000; ) {
    const n = await z(); if (n !== null && n < 10.5) break
    const own = await Promise.race([p.evaluate(() => { const m = window.__museum; if (!m.walk) return false; if (!m.visitor.walkTarget) m.walk({ x: 0, z: 9.5 }); return true }).catch(() => true), wait(40000).then(() => true)])
    if (!own) { await p.keyboard.down('Shift'); await p.keyboard.down('ArrowUp') }
    if (!turned) turned = await Promise.race([p.evaluate(async () => {
      const last = performance.getEntriesByType('mark').filter((e) => e.name === 'held on foot' || e.name === 'goes on').at(-1)
      if (last?.name !== 'held on foot' || performance.now() - last.startTime < 3000) return false
      const m = window.__museum, el = m.gl.domElement, seen = new Set(), t0 = performance.now(), t = () => performance.now() - t0
      const say = (type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, clientX: 700 + 60 * Math.sin(t() / 500), clientY: 300 }))
      say('pointerdown')
      while (t() < 3000) { say('pointermove'); seen.add(m.visitor.yaw.toFixed(5)); await new Promise((k) => setTimeout(k, 20)) }
      say('pointerup'); window.__foot.answers = +((seen.size * 1000) / t()).toFixed(1); return true
    }).catch(() => false), wait(40000).then(() => true)])
    await wait(500)
  }
  await p.keyboard.up('ArrowUp'); await p.keyboard.up('Shift')
  }
  await wait(40000)
  await p.keyboard.down('ArrowLeft').catch(() => {}); await wait(6000); await p.keyboard.up('ArrowLeft').catch(() => {})
  await wait(3000)
  for (const room of ROOMS) { await Promise.race([p.evaluate((q) => window.__museum.teleport(...q), room).catch(() => {}), wait(40000)]); await wait(20000) }
  const r = await Promise.race([p.evaluate(() => { const w = window.__foot; return { lostAfter: w.lost, answers: w.answers, veilSeconds: w.veil ?? null, veils: w.veils, newAtOnce: w.most, ready: performance.getEntriesByType('mark').filter((e) => e.name.startsWith('room ready')).map((e) => [e.name.slice(12), Math.round((e.startTime - w.in) / 1000)]), held: performance.getEntriesByType('mark').filter((e) => e.name === 'held on foot' || e.name === 'goes on').map((e) => +((e.startTime - w.in) / 1000).toFixed(1)), courtAfter: w.court, at: Math.round(window.__museum.visitor.z), halts: w.halts.sort((a, b) => b[0] - a[0]).slice(0, 8), over100: w.halts.length, sum: Math.round(w.halts.reduce((n, h) => n + h[0], 0) / 100) / 10, tier: window.__museum.store.getState().tier } }).catch((e) => ({ error: e.message })), wait(60000).then(() => ({ error: 'no answer' }))])
  if (/^new/.test(name) && (!r || r.error || r.lostAfter !== null || r.courtAfter === null || !open)) red = 1
  console.log(JSON.stringify({ name: how, of: name, tier, visit: v, door, ...r }))
  // and a look at the wall where a shelf once hung in the middle of a panel
  if (r && !r.error) for (const [side, x, z, look] of [['front', -3.71, -11.41, 342], ['side', -5.4, -10.15, 332]]) {
    await Promise.race([(async () => { await p.evaluate((q) => window.__museum.teleport(...q, 0), [x, z, look]); await wait(9000); await p.screenshot({ path: `foot-pictures/gallery-c-${side}-${name}-${how}.jpg`, quality: 85 }) })().catch(() => {}), wait(40000)])
  }
  // the Entry Ways at night, whose long wall was taken for a black picture
  if (r && !r.error) {
    await Promise.race([p.evaluate(() => window.__museum.store.getState().setTimeOfDay('night')).catch(() => {}), wait(40000)])
    for (const [n, yaw] of [165, 200, 0].entries()) await Promise.race([(async () => { await p.evaluate((q) => window.__museum.teleport(0, 14.2, q, 0), yaw); await wait(n ? 4000 : 12000); await p.screenshot({ path: `foot-pictures/entry-ways-night-${yaw}-${name}-${how}.jpg`, quality: 85 }) })().catch(() => {}), wait(40000)])
  }
  await Promise.race([b.close(), wait(8000)]); line.close()
}
process.exit(red)
