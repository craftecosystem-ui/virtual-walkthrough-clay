/**
 * Towards rooms that are not ready yet, by the keys, by clicks on the floor, by a finger on the round stick and with the guided tour: one is held a step before the place from which they are seen, with the
 * picture whole and no veil, and goes on by oneself when they are ready; the tour neither pauses nor jumps.
 *   node scripts/look/held.mjs <address> [keys|click|touch|tour|look …]
 * `look`: held, one turns the head: does the picture still answer, at least twice a second or, where a picture alone takes longer, hardly less often than when one is not held (`answers`, `free`: so many different directions a second)? BUSY=0: the chip works as it does, for how long one is held (`heldFor`, seconds) compared with another build; TIER: the level.
 * On the level Low, in software. The graphics chip is made to look busy on purpose (the page is told that no portion is done yet) from the door on until one has been held for eight seconds. It ends with an error when one was never held (then nothing was tried), when a veil came down, or when one does not arrive.
 */
import fs from 'node:fs'
import pp from 'puppeteer-core'

const [at, ...ways] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms)), FROM = 33, PAST = 30.2
fs.mkdirSync('held-pictures', { recursive: true })
let red = 0
for (const way of ways.length ? ways : ['keys', 'click', 'touch', 'tour']) {
  const touch = way === 'touch', size = touch ? { width: 390, height: 844, hasTouch: true, isMobile: true } : { width: 480, height: 300 }
  const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, defaultViewport: size, args: ['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument(() => { const G = WebGL2RenderingContext.prototype, asked = G.getSyncParameter; G.getSyncParameter = function (s, what) { return window.__busy ? this.UNSIGNALED : asked.call(this, s, what) } })
  await p.goto(`${at}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${process.env.TIER ?? 'low'}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  await p.waitForFunction((busy) => { const s = window.__museum?.store.getState(); return !!s?.sceneCompiled && s.phase !== 'loading' && ((window.__busy = busy) || true) }, { timeout: 400000, polling: 250 }, process.env.BUSY !== '0')
  await p.evaluate((way, from) => {
    const m = window.__museum, w = (window.__held = { rows: [], veils: 0, paused: 0, jumped: 0 }); let was = from
    m.store.getState().setPhase('entered'); document.activeElement?.blur?.(); m.teleport(0, from, 0, 0)
    setInterval(() => {
      const last = performance.getEntriesByType('mark').filter((e) => e.name === 'held on foot' || e.name === 'goes on').at(-1), z = m.visitor.z
      if (document.querySelector('.ui-fade.is-on')) w.veils++
      if (way === 'tour' && m.touring.getState().paused) w.paused++
      if (Math.abs(z - was) > 8) w.jumped++
      was = z; w.rows.push([Math.round(performance.now()), +z.toFixed(2), last?.name === 'held on foot'])
    }, 100)
  }, way, FROM)
  // the picture is drawn once from here before one sets off
  await wait(300)
  const t0 = Date.now(), z = () => p.evaluate(() => window.__museum.visitor.z)
  /** Drags the picture to and fro for ten seconds, as a pointer on the canvas would: so many directions a second are seen. */
  const turns = () => p.evaluate(async () => {
    const m = window.__museum, el = m.gl.domElement, seen = new Set(), t0 = performance.now(), t = () => performance.now() - t0
    const say = (type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, clientX: 240 + 60 * Math.sin(t() / 700), clientY: 150 }))
    say('pointerdown')
    while (t() < 10000) { say('pointermove'); seen.add(m.visitor.yaw.toFixed(5)); await new Promise((k) => setTimeout(k, 20)) }
    say('pointerup'); return (seen.size * 1000) / t()
  })
  // the first pictures of a visit are slow: only then is it asked how often it answers where nobody is held
  if (way === 'look') await wait(6000)
  const free = way === 'look' ? await turns() : null
  if (free !== null) { await p.evaluate((from) => window.__museum.teleport(0, from, 0, 0), FROM); await wait(1000) }
  if (way === 'keys') await p.keyboard.down('w')
  if (way === 'tour') await p.evaluate(() => window.__museum.tour.start(3))
  let took = false, answers = null
  if (touch) { const q = await p.evaluate(() => { const r = document.querySelector('.ui-joy').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }); await p.touchscreen.touchStart(...q); await p.touchscreen.touchMove(q[0], q[1] - 45) }
  while ((await z()) > PAST && Date.now() - t0 < 600000) {
    if ((way === 'click' || way === 'look') && !(await p.evaluate(() => !!window.__museum.visitor.walkTarget))) await p.mouse.click(240, 200)
    if (!took && (await p.evaluate(() => window.__held.rows.at(-1)?.[2]))) { took = true; await wait(way === 'look' ? 4000 : process.env.BUSY === '0' ? 0 : 8000)
      if (way === 'look') {
        answers = await turns(); break
      }
      await p.screenshot({ path: `held-pictures/${way}.png` }); await p.evaluate(() => { window.__busy = false }) }
    await wait(500)
  }
  if (way === 'keys') await p.keyboard.up('w')
  if (touch) await p.touchscreen.touchEnd()
  const r = await p.evaluate(() => { const w = window.__held, h = w.rows.filter((q) => q[2]), places = []; w.rows.forEach((q, i) => { if (q[2]) w.rows[i - 1]?.[2] ? (places.at(-1)[1] = q[1]) : places.push([q[1], q[1]]) }); return { heldFor: +(h.length / 10).toFixed(1), places, moved: +Math.max(0, ...places.map((q) => Math.abs(q[0] - q[1]))).toFixed(2), veils: w.veils, paused: w.paused, jumped: w.jumped, z: +window.__museum.visitor.z.toFixed(1) } })
  const good = r.heldFor > 0 && r.moved < 0.6 && !r.veils && !r.paused && !r.jumped && (way === 'look' ? r.heldFor > 7 && free > 0.5 && answers >= Math.min(2, free * 0.6) : r.z <= PAST + 0.1)
  if (!good) red = 1
  console.log(JSON.stringify({ name: 'held', way, good, seconds: Math.round((Date.now() - t0) / 1000), ...(answers === null ? {} : { answers: +answers.toFixed(1), free: +free.toFixed(1) }), ...r }))
  await Promise.race([b.close(), wait(8000)])
}
process.exit(red)
