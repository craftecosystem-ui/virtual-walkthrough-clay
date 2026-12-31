/**
 * The two helpers of the museum used in one visit: the one that reads the colour of a film (the light of the theatre's screen) and the one that prepares the ray-traced view.
 *   node scripts/look/workers.mjs <address> <film | ray: which of them first>
 * Once as the museum is, once with the addresses the build gives (utils/ownWorkers.ts taken back), for comparison. Red when one of them does not answer as what it was asked for.
 * The museum shows no film yet: this test hands it one through the content, on the theatre's screen, as a curator would add it.
 * On High, where both are; a small picture, as this draws in software.
 */
import pp from 'puppeteer-core'

const [at, first = 'film'] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms))
let good = false
for (const asBuilt of [false, true]) {
  const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, defaultViewport: { width: 960, height: 540 }, args: ['--mute-audio', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage(), t0 = Date.now(), s = () => Math.round((Date.now() - t0) / 1000), errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
  await p.evaluateOnNewDocument((asBuilt) => {
    window.__made = []; window.__step = ''
    // how long the page stood still at a stretch: a worker's word waits as long
    window.__still = {}; let was = performance.now(); setInterval(() => { const t = performance.now(), k = window.__step; window.__still[k] = Math.max(window.__still[k] ?? 0, Math.round((t - was) / 1000)); was = t }, 200)
    const film = { id: 'test-film', title: 'Film', src: '/videos/theatre-film.webm', placement: { surface: 'th-screen', at: 4, centerHeight: 2.4 }, width: 5, screen: 'flat', lightSpill: true, audio: { mode: 'none', volume: 0, refDistance: 1, rolloff: 1, maxDistance: 10 }, playback: 'click', loop: true }
    const plain = window.fetch
    window.fetch = (a, o) => (/\/api\/content/.test(String(a?.url ?? a)) ? Promise.resolve(new Response(JSON.stringify({ artworks: [], videos: [film] }), { headers: { 'content-type': 'application/json' } })) : plain(a, o))
    const Plain = window.Worker
    window.Worker = class extends Plain {
      constructor(address, options) {
        const u = String(address); super(asBuilt ? u.replace(/[?&]w=\w+/, '') : u, options)
        const one = { at: Math.round(performance.now() / 1000), said: null, ended: null, step: window.__step, kind: u.split('#')[1]?.length ?? 0, file: u.split('#')[0].split('/').pop(), says: [] }
        if (/turbopack|_next/.test(u)) window.__made.push(one)
        const end = this.terminate; this.terminate = () => { one.ended = Math.round(performance.now() / 1000); end.call(this) }
        this.addEventListener('message', ({ data: d }) => { const say = d?.type === 'ready' || d?.serialized ? 'ray' : typeof d?.r === 'number' ? 'film' : d?.error ? 'error' : 'other'; one.said ??= Math.round(performance.now() / 1000); if (!one.says.includes(say)) one.says.push(say); if (say === 'film') (one.colours ??= []).push([d.r, d.g, d.b].map((v) => +v.toFixed(2)).join(' ')) })
      }
    }
  }, asBuilt)
  await p.goto(`${at}/gallery?noarrival&noanalytics&nolive&lang=en&quality=high`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  const until = async (f, most, ...a) => { for (const t = Date.now(); Date.now() - t < most * 1000; await wait(1000)) if (await p.evaluate(f, ...a).catch(() => false)) return true; return false }
  const open = await until(() => window.__museum?.store.getState().phase === 'ready', 420), door = s()
  await p.evaluate(() => window.__museum.store.getState().setPhase('entered')); await p.setViewport({ width: 320, height: 180 })
  const answered = (step) => until((step) => window.__made.some((w) => w.step === step && w.says.includes(step)), 150, step)
  const steps = {
    film: async () => {
      await p.evaluate(() => { window.__step = 'film' })
      // every film that is there and stands still is started, until the light of a screen asks for its colour
      await until(() => { for (const [id, m] of Object.entries(window.__mediaDebug?.() ?? {})) if (m.paused) window.dispatchEvent(new CustomEvent('museum:video_toggle', { detail: { id } })); return window.__made.some((w) => w.step === 'film') }, 150)
      const yes = await answered('film')
      // stopped again: on a page that draws in software a playing film leaves the other helper no time
      await p.evaluate(() => { for (const [id, m] of Object.entries(window.__mediaDebug())) if (!m.paused) window.dispatchEvent(new CustomEvent('museum:video_toggle', { detail: { id } })) })
      return yes
    },
    ray: async () => {
      await p.evaluate(() => { window.__step = 'ray'; window.__raytrace.getState().setEnabled(true); (document.activeElement)?.blur?.() })
      await p.keyboard.press('KeyP')
      await until(() => window.__made.some((w) => w.step === 'ray'), 150)
      const yes = await answered('ray')
      await p.keyboard.press('Escape'); await wait(3000)
      return yes
    },
  }
  // the ray-traced view only where it is offered (effects/rayTraceStore.ts)
  const offered = await p.evaluate(() => !!window.__raytrace?.getState().offered).catch(() => false), order = (first === 'film' ? ['film', 'ray'] : ['ray', 'film']).filter((o) => offered || o === 'film'), got = {}
  if (open) for (const step of order) got[step] = await steps[step]()
  const seen = await p.evaluate(() => ({ made: window.__made.map((w) => ({ ...w, colours: [...new Set(w.colours ?? [])].slice(0, 6) })), films: window.__mediaDebug?.(), ray: window.__raytrace?.getState().status, longestStandstill: window.__still })).catch((e) => e.message)
  console.log(JSON.stringify({ name: 'workers', addresses: asBuilt ? 'of the build' : 'own', order, door, answered: got, seconds: s(), ...seen, errors: errors.slice(0, 4) }))
  if (!asBuilt) good = order.every((o) => got[o])
  await b.close()
}
process.exit(good ? 0 : 1)
