/** One visit on the live site as a person makes it: Enter, the forecourt, on foot through the entrance door, the court, the theatre by the map, the ray-traced view, E and Enter at a work. Prints what was there and keeps a picture of each step.  node scripts/look/live-visit.mjs <address> <out> */
import fs from 'node:fs'
import pp from 'puppeteer-core'
const [at = 'https://clay-traditions.vercel.app', out = 'out'] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms)); fs.mkdirSync(out, { recursive: true })
const b = await pp.launch({ executablePath: process.env.CHROME_PATH, headless: true, protocolTimeout: 900000, defaultViewport: { width: 1536, height: 730 }, args: ['--mute-audio', '--no-sandbox', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage(), t0 = Date.now(), s = () => +((Date.now() - t0) / 1000).toFixed(1), errors = [], hosts = {}
await p.emulateTimezone('Asia/Kolkata')
p.on('pageerror', (e) => errors.push(`${s()} s page: ${e.message.slice(0, 200)}`)); p.on('console', (m) => m.type() === 'error' && errors.push(`${s()} s: ${m.text().slice(0, 200)} ${m.location()?.url ?? ''}`))
p.on('response', (r) => { if (r.status() >= 400) errors.push(`${s()} s: ${r.status()} ${r.url().slice(0, 160)}`); if (/\.(glb|webp|webm|mp4|ktx2)(\?|$)/.test(r.url())) { const h = new URL(r.url()).host; hosts[h] = (hosts[h] ?? 0) + 1 } })
await p.evaluateOnNewDocument(() => { const w = (window.__v = { lost: [], back: [], gaps: [] }); addEventListener('webglcontextlost', () => w.lost.push(Math.round(performance.now() / 1000)), true); let was = 0; const f = (t) => { if (was && t - was > 300) w.gaps.push([+(t / 1000).toFixed(1), Math.round(t - was)]); was = t; requestAnimationFrame(f) }; requestAnimationFrame(f) })
const st = () => p.evaluate(() => { const m = window.__museum, g = m?.store.getState(); return { phase: g?.phase, tier: g?.tier, zone: g?.currentZone ?? g?.zone, at: m ? [+m.visitor.x.toFixed(1), +m.visitor.z.toFixed(1)] : null, nearby: g?.nearby?.title ?? null, open: g?.selection?.id ?? null, ray: (({ status, samples }) => ({ status, samples }))(window.__raytrace?.getState() ?? {}), lost: window.__v.lost, notice: document.querySelector('[role="alert"]')?.textContent?.slice(0, 120) ?? null } }).catch((e) => ({ error: e.message.slice(0, 120) }))
const note = async (step, more = {}) => { await p.screenshot({ path: `${out}/${step}.png` }).catch((e) => errors.push(`${step}: ${e.message}`)); console.log(JSON.stringify({ step, s: s(), ...more, ...(await st()) })) }
const until = async (f, most, ...a) => { for (const t = Date.now(); Date.now() - t < most * 1000; await wait(400)) if (await p.evaluate(f, ...a).catch(() => false)) return +((Date.now() - t) / 1000).toFixed(1); return null }
await p.goto(`${at}/gallery?noanalytics&nolive&lang=en&quality=high`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await until(() => window.__museum?.store.getState().phase === 'ready', 300); await wait(1000); await note('1-door')
const pressed = await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((e) => /^\s*Enter/.test(e.textContent) && !/without/.test(e.textContent) && e.checkVisibility()); e?.click(); return e?.textContent ?? null })
await until(() => window.__museum.store.getState().phase === 'entered', 60); await wait(5000); await note('2-arriving', { pressed }); await wait(25000); await note('3-inside')
// a question that may stand there is closed as a person would, then on foot through the entrance door
await p.keyboard.press('Escape'); await p.evaluate(() => window.__museum.teleport(0, 38, 0, 0)); await wait(3000); await note('4-before-the-door')
const from = await st(); await p.mouse.click(768, 200).catch(() => {}); const began = Date.now(); let walk = null, door = null
// pressed anew every ten seconds, as anybody does who has stopped: graphics that are lost let go of the key
while (walk === null && Date.now() - began < 240000) { await p.keyboard.down('w'); const there = await until(() => window.__museum.visitor.z < 24, 10); await p.keyboard.up('w'); const z = await p.evaluate(() => window.__museum.visitor.z).catch(() => 99); if (z < 30) door ??= Math.round((Date.now() - began) / 1000); if (there !== null) walk = Math.round((Date.now() - began) / 1000) } await wait(1500); await note('5-through-the-door', { from: from.at, throughTheDoorAfter: door, walk })
await p.evaluate(() => window.__museum.teleport(0, 9.5, 0, 2)); await wait(30000); await note('6-court')
const lost = await p.evaluate(() => window.__v.lost.length); if (lost) { const back = await until(() => { const m = window.__museum; return m.store.getState().sceneCompiled && !m.gl?.getContext().isContextLost() }, 240); await wait(5000); await note('6b-after-the-loss', { back }) }
await p.evaluate(() => window.__museum.store.getState().setMapOpen(true)); await wait(2000)
const room = await p.evaluate(() => { const e = [...document.querySelectorAll('.ui-map__svg [role="button"]')].find((e) => /Theatre/.test(e.getAttribute('aria-label') ?? '')); e?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return e?.getAttribute('aria-label') ?? null })
await wait(20000); await note('7-theatre', { room })
await p.evaluate(() => { location.hash = 'object=team-harvest-guardian' }); await wait(15000); await note('8-at-the-guardian')
for (const [k, key] of [['e', 'e'], ['enter', 'Enter']]) { await p.evaluate(() => { document.activeElement?.blur?.(); window.__museum.store.getState().select(null) }); await wait(1500); const shut = await p.evaluate(() => !window.__museum.store.getState().selection); await p.keyboard.press(key); const opened = await until(() => !!window.__museum.store.getState().selection, 8); await wait(1500); await note(`9-${k}`, { shut, opened }); await p.keyboard.press('Escape'); await wait(1500) }
await p.evaluate(() => window.__museum.teleport(0, 9.5, 0, 2)); await wait(4000); await p.evaluate(() => document.activeElement?.blur?.()); await p.keyboard.press('p')
if (await p.evaluate(() => window.__raytrace?.getState().offered === false)) { await wait(3000); await note('10-photo-mode', { rayTracedButton: await p.evaluate(() => [...document.querySelectorAll('.ui-photo button')].some((e) => /ray/i.test(`${e.ariaLabel} ${e.textContent}`))) }) } else {
// on Medium, where the museum may be after a loss, the view is switched on by the visitor
const own = await p.evaluate(() => { const r = window.__raytrace.getState(); if (window.__museum.store.getState().tier === 'medium') { r.setEnabled(true); return false } return true })
const first = await until(() => window.__raytrace.getState().samples >= 1, 120), many = await until(() => window.__raytrace.getState().samples >= 40, 150); await note('10-ray-traced', { byItself: own, first, many })
}
await p.keyboard.press('Escape'); await wait(4000); await note('11-end')
const v = await p.evaluate(() => window.__v).catch(() => null)
console.log(JSON.stringify({ lost: v?.lost, halts: v?.gaps.sort((a, b) => b[1] - a[1]).slice(0, 10), hosts, errors: errors.length })); for (const e of [...new Set(errors)].slice(0, 20)) console.log('  ', e)
await b.close()
