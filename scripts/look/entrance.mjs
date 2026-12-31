/**
 * How somebody comes in who has never been here, and what the first rooms are like: seconds until "Enter" is there, what came before it and from where, the longest halts, the bytes of the visit, and a picture of each room.
 *   node scripts/look/entrance.mjs <address> [low|medium|high] [line, see slow.mjs: 16, 50/16, 0 …] [out folder] [name]
 * One row of figures is printed and kept as <name>-<tier>-<line>.json. VISITS=2: the same visitor comes a second time. QUERY adds to the address. HOW=hurry or link: see below. With a CDN fault played it ends with an error when a work is missing in the rooms.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pp from 'puppeteer-core'
import { slow } from './slow.mjs'

const [at = 'https://clay-traditions.vercel.app', tier = 'high', megabits = '0', out = 'entrance', name = 'live'] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms)), file = `${name}-${tier}-${megabits.replace('/', '-')}`
fs.mkdirSync(out, { recursive: true })
/** [name, x, z, compass heading, pitch, seconds there] */
const ROOMS = [['forecourt', 0, 44, 0, 6, 6], ['court', 0, 9.5, 0, 2, 9], ['podiums', 11.6, 4.6, 100, -6, 9], ['wine-hall', -16.6, -8.6, 262, -4, 14]]
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-')), line = await slow(megabits, at), rows = []
const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, userDataDir: profile, protocolTimeout: 900000, defaultViewport: { width: 1536, height: 730 }, args: ['--mute-audio', '--no-sandbox', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache', ...line.args] })
for (let visit = 1; visit <= Number(process.env.VISITS ?? 1); visit++) {
  const p = await b.newPage(), errors = [], before = { ...line.asked }; await p.emulateTimezone('Asia/Kolkata'); p.on('pageerror', (e) => errors.push(e.message.slice(0, 200))); p.on('console', (m) => /could not be downloaded|failed to load/.test(m.text()) && errors.push(m.text().slice(0, 200)))
  await p.evaluateOnNewDocument(() => {
    performance.setResourceTimingBufferSize(9000); let lostAt = 0; addEventListener('webglcontextlost', () => { lostAt ||= performance.now(); window.__in.lost = window.__in.entered ? +((lostAt - window.__in.entered) / 1000).toFixed(1) : -1 }, true); const w = (window.__in = { lost: null, long: [], gaps: [], open: 0, compiled: 0, models: 0, entered: 0 }); let was = 0
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ type: 'longtask', buffered: true })
    const f = (t) => { const s = window.__museum?.store.getState(); if (s) { if (!w.compiled && s.sceneCompiled) w.compiled = t; if (!w.open && s.phase !== 'loading') w.open = t; if (w.entered) { if (was) w.gaps.push([Math.round(t - w.entered), Math.round(t - was)]); was = t } } requestAnimationFrame(f) }; requestAnimationFrame(f)
  })
  const t0 = Date.now(); await p.goto(`${line.base}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${tier}${process.env.QUERY ?? ''}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  await p.waitForFunction(() => window.__in.open, { timeout: 600000, polling: 100 }); const atDoor = { ...line.asked }
  const files = await p.evaluate(() => performance.getEntriesByType('resource').map((e) => ({ u: e.name, from: e.startTime, to: e.responseEnd, n: e.encodedBodySize })))
  await p.evaluate(() => { const s = window.__museum.store.getState(); window.__in.entered = performance.now(); s.setPhase('entered'); s.setA11y({ reducedMotion: true }); s.setTimeOfDay('midday') })
  const pictures = await p.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' }); void pictures
  // HOW=hurry: straight at the podiums from the door on, through the walls, at the briskest pace; HOW=link: taken there at once by a link. How long is anything seen from there not whole?
  let way
  if (process.env.HOW === 'hurry') way = await p.evaluate(() => new Promise((done) => {
    const m = window.__museum, missing = window.__missing, bad = {}, t0 = performance.now(); let was = t0, s = 0, notWhole = 0
    // as the visitor's own feet: a picture that stands still does not carry anybody on
    const go = (t) => { const dt = Math.min(0.1, Math.max(0, t - was) / 1000); was = t; s += dt; const k = Math.min(1, s * 2.6 / 60.5), x = 11.6 * k, z = 64 - 59.4 * k; m.teleport(x, z, 10, 0)
      const l = missing?.(x, z) ?? []; if (l.length) { notWhole += dt; for (const u of l) (bad[u] ??= [+s.toFixed(1), 0])[1] = +s.toFixed(1) }
      if (k < 1) requestAnimationFrame(go); else done({ walked: +s.toFixed(1), clock: Math.round((t - t0) / 1000), notWhole: missing ? +notWhole.toFixed(1) : null, files: Object.keys(bad).length, some: Object.entries(bad).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8) }) }
    requestAnimationFrame(go) }))
  if (process.env.HOW === 'link') { way = await p.evaluate(() => new Promise((done) => { const t0 = performance.now(), m = window.__museum, veil = () => +getComputedStyle(document.querySelector('.ui-fade')).opacity; let seen = 0; location.hash = 'object=team-harvest-guardian'; const go = () => { const s = (performance.now() - t0) / 1000, there = m.visitor.z < 30, whole = (window.__missing?.(m.visitor.x, m.visitor.z) ?? []).length === 0; if (there && veil() < 0.98 && !whole) seen++; if ((there && veil() < 0.02) || s > 60) done({ veilSeconds: +s.toFixed(1), whole, framesNotWhole: seen, at: [m.visitor.x, m.visitor.z] }); else requestAnimationFrame(go) }; requestAnimationFrame(go) })); await wait(1500); await p.screenshot({ path: path.join(out, `${file}-link.png`) }) }
  for (const [room, x, z, yaw, pitch, s] of ROOMS) { await p.evaluate((q) => window.__museum.teleport(...q), [x, z, yaw, pitch]); await wait(s * 1000); if (visit === 1) await p.screenshot({ path: path.join(out, `${file}-${room}.png`) }) }
  const r = await p.evaluate(() => ({ ...window.__in, chip: (() => { const g = window.__museum.gl?.getContext(), x = g?.getExtension('WEBGL_debug_renderer_info'); return x && g.getParameter(x.UNMASKED_RENDERER_WEBGL) })() })), g = r.gaps.map(([, d]) => d).sort((x, y) => y - x), held = r.long.filter(([t]) => t < r.open).sort((x, y) => y[1] - x[1]), l = held.map(([, d]) => d)
  const kinds = {}; for (const f of files) { const u = new URL(f.u, line.base), k = u.pathname.replace(/^\/clay\/assets\/[0-9a-f]{12}/, ''), d = path.join('public', k), n = fs.existsSync(d) && fs.statSync(d).isFile() ? fs.statSync(d).size : f.n, kind = /^\/_next/.test(k) ? 'code' : k.split('/').slice(1, k.startsWith('/models') ? 3 : 2).join('/') || 'page', o = (kinds[kind] ??= { files: 0, MB: 0, from: 1e9, to: 0 }); if (f.from > r.open || u.protocol === 'blob:') continue; o.files++; o.MB += n / 1e6; o.from = Math.min(o.from, f.from / 1000); o.to = Math.max(o.to, f.to / 1000) }
  const mb = (a, z, k) => +((z[k] - a[k]) / 1e6).toFixed(1), row = { name, tier, line: megabits, graphicsLostAfter: r.lost, cdn: process.env.CDN ?? '', visit, enter: +(r.open / 1000).toFixed(1), compiled: +(r.compiled / 1000).toFixed(1), siteMB: mb(before, atDoor, 'siteBytes'), storeMB: mb(before, atDoor, 'storeBytes'), visitSiteMB: mb(before, line.asked, 'siteBytes'), visitStoreMB: mb(before, line.asked, 'storeBytes'), haltBefore: l[0] ?? 0, longBefore: l.reduce((n, d) => n + d, 0), haltAfter: g[0] ?? 0, over100After: g.filter((d) => d > 100).length, pictures: g.length, errors: errors.length, ...(way && { way }) }
  rows.push(row); console.log(JSON.stringify(row)); console.log(`  ${r.chip}; ${((Date.now() - t0) / 1000).toFixed(0)} s in all; files:`, JSON.stringify(line.asked))
  for (const [k, o] of Object.entries(kinds).sort((x, y) => y[1].MB - x[1].MB)) if (o.files) console.log(`  ${o.MB.toFixed(1).padStart(7)} MB ${String(o.files).padStart(4)} files, ${o.from.toFixed(1)} to ${o.to.toFixed(1)} s  ${k}`)
  console.log('  halts before the door (when: how long):', held.slice(0, 8).map(([t, d]) => `${t}: ${d}`).join(', '), ' after it (when: how long):', [...r.gaps].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([t, d]) => `${t}: ${d}`).join(', ')); for (const e of [...new Set(errors)].slice(0, 6)) console.log('  page:', e)
  await p.close()
}
await b.close(); line.close(); fs.writeFileSync(path.join(out, `${file}${process.env.CDN ? '-' + process.env.CDN : ''}.json`), JSON.stringify(rows)); process.exit(rows.some((r) => r.errors && r.cdn) ? 1 : 0)
