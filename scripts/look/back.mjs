/**
 * The graphics are taken away inside a room: after how many seconds is the museum there again, does the visitor stand where they stood, and is it their room that was made ready?
 *   node scripts/look/back.mjs <address> [tier] [line, see slow.mjs] [name]
 * One visit for each of two rooms. `back`: seconds from the loss to a whole picture; `apart`: metres between the place before and the camera of the first picture; `halts`: the longest pictures in the half minute after it, in ms (whoever stands where nothing was made ready waits there).
 * Then they are taken away for the second time: the notice must come, and its button must lead back to the same place (`again`).
 * It ends with an error when the museum does not come back, or somewhere else. Pictures in the folder back-pictures.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pp from 'puppeteer-core'
import { slow } from './slow.mjs'

const [at, tier = 'high', megabits = '0', name = 'new'] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms)), soft = process.platform === 'linux'
let red = 0
fs.mkdirSync('back-pictures', { recursive: true })
for (const [room, x, z, yaw] of [['podiums', 11.6, 4.6, 100], ['wine-hall', -16.6, -8.6, 262]]) {
  const line = await slow(megabits, at), b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'clay-')), protocolTimeout: 900000, defaultViewport: { width: 1536, height: 730 }, args: ['--mute-audio', '--no-sandbox', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache', ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu']), ...line.args] })
  const p = await b.newPage(), t0 = Date.now(), errors = []; p.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
  await p.evaluateOnNewDocument(() => { window.__marks = []; const w = (window.__back = { lost: 0, back: 0, first: null, gaps: [] }); let was = 0
    const f = (t) => { const m = window.__museum, s = m?.store.getState()
      if (w.lost && !w.back && m.gl !== window.__was && s.sceneCompiled) { w.back = performance.now() }
      if (w.back && t - w.back < 30000) { if (was) w.gaps.push(Math.round(t - was)); was = t }
      requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await p.goto(`${line.base}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  const state = () => Promise.race([p.evaluate(() => { const s = window.__museum?.store.getState(); return { phase: s?.phase, tier: s?.tier, compiled: !!s?.sceneCompiled, back: window.__back.back, lost: window.__back.lost } }).catch(() => null), wait(30000)])
  const until = async (ok, most) => { for (const t = Date.now(); Date.now() - t < most * 1000; await wait(500)) { const s = await state(); if (s && ok(s)) return s } return null }
  const door = await until((s) => s.compiled && s.phase !== 'loading', 500), opened = Math.round((Date.now() - t0) / 1000)
  let r = { door: door ? opened : null }
  if (door) {
    await p.evaluate((q) => { const m = window.__museum; m.store.getState().setPhase('entered'); m.store.getState().setTimeOfDay('midday'); m.teleport(...q, 0) }, [x, z, yaw])
    // the rooms behind are made ready meanwhile, as in a visit
    await wait(soft ? 20000 : 45000)
    await p.screenshot({ path: `back-pictures/${name}-${room}-before.png` }).catch(() => {})
    await p.evaluate(() => { const m = window.__museum; window.__was = m.gl; window.__place = [m.visitor.x, m.visitor.z, m.visitor.yaw]; window.__back.lost = performance.now(); m.gl.getContext().getExtension('WEBGL_lose_context').loseContext() })
    const s = await until((q) => q.back > 0, 400)
    await wait(32000)
    r = { ...r, ...(await p.evaluate(() => { const m = window.__museum, w = window.__back, v = m.visitor; return { back: w.back ? +((w.back - w.lost) / 1000).toFixed(1) : null, apart: +Math.hypot(v.x - window.__place[0], v.z - window.__place[1]).toFixed(2), turned: +Math.abs(v.yaw - window.__place[2]).toFixed(2), halts: w.gaps.sort((a, b) => b - a).slice(0, 5), tier: m.store.getState().tier, programs: m.gl?.info.programs?.length, marks: window.__marks.filter((q) => q[1] > w.lost).map(([n, t]) => [n, +((t - w.lost) / 1000).toFixed(1)]) } })) }
    await p.screenshot({ path: `back-pictures/${name}-${room}-after.png` }).catch(() => {})
    if (!s || r.apart > 0.05 || r.turned > 0.05) red = 1
    // the second time: the notice, and whoever presses its button stands where they stood
    const here = await p.evaluate(() => { const m = window.__museum; const q = [m.visitor.x, m.visitor.z, m.visitor.yaw]; m.gl.getContext().getExtension('WEBGL_lose_context').loseContext(); return q })
    const button = await p.waitForSelector('.ui-nogl button', { timeout: 60000 }).catch(() => null)
    await p.screenshot({ path: `back-pictures/${name}-${room}-notice.png` }).catch(() => {})
    r.again = { notice: !!button }
    if (button) {
      await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {}), button.click()])
      const open = await until((q) => q.compiled && q.phase !== 'loading', 500)
      await p.evaluate(() => window.__museum.store.getState().setPhase('entered')).catch(() => {}); await wait(6000)
      r.again = { ...r.again, open: !!open, ...(await p.evaluate((q) => { const m = window.__museum, v = m.visitor; return { apart: +Math.hypot(v.x - q[0], v.z - q[1]).toFixed(2), turned: +Math.abs(v.yaw - q[2]).toFixed(2), tier: m.store.getState().tier, left: sessionStorage.getItem('museum.place') } }, here).catch((e) => ({ error: e.message }))) }
      await p.screenshot({ path: `back-pictures/${name}-${room}-again.png` }).catch(() => {})
    }
    if (!(r.again.open && r.again.apart < 0.05 && r.again.turned < 0.05 && r.again.left === null)) red = 1
  } else red = 1
  console.log(JSON.stringify({ name: 'back', of: name, tier, room, ...r, errors: [...new Set(errors)].slice(0, 3) }))
  await Promise.race([b.close(), wait(8000)]); line.close()
}
process.exit(red)
