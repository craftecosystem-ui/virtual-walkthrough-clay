/**
 * A browser that refuses the graphics at first, or takes them away: the museum has to come up by itself.
 *   node scripts/look/refused.mjs <address> [tier]
 * Three visits: refused for 5 s (the loading screen stays, no notice), refused for 30 s (the notice with its button comes, then the museum), and taken away once inside, with the graphics refused for 5 s from the moment the page asks for new ones (a page that draws in software may take long to ask).
 */
import pp from 'puppeteer-core'

const [at, tier = 'low'] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms))
let red = 0
for (const [name, refuse, lose] of [['refused for 5 s', 5, 0], ['refused for 30 s', 30, 0], ['taken away inside', 0, 5]]) {
  const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, defaultViewport: { width: 1280, height: 720 }, args: ['--mute-audio', '--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
  await p.evaluateOnNewDocument((s) => {
    window.__shut = performance.now() + s * 1000; window.__no = 0; window.__notice = 0
    const of = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (k, ...a) { if (/webgl/.test(k) && performance.now() < window.__shut) { window.__no++; if (window.__then) { window.__shut = performance.now() + window.__then; window.__then = 0 } return null } return of.call(this, k, ...a) }
    setInterval(() => { if (document.querySelector('.ui-nogl')) window.__notice ||= Math.round(performance.now() / 1000) }, 200)
  }, refuse)
  const t0 = Date.now(), look = () => p.evaluate(() => { const s = window.__museum?.store.getState(); return { phase: s?.phase, compiled: !!s?.sceneCompiled, tier: s?.tier, refused: window.__no, notice: window.__notice, button: !!document.querySelector('.ui-nogl button'), canvas: !!document.querySelector('.museum-canvas canvas') } })
  await p.goto(`${at}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  let s, seen = 0
  const until = async (ok, most) => { const t = Date.now(); while (Date.now() - t < most * 1000) { s = await look().catch(() => s); seen ||= s?.button ? Math.round((Date.now() - t0) / 1000) : 0; if (s && ok(s)) return true; await wait(500) } return false }
  let good = await until((x) => x.phase === 'ready' && x.compiled, 400)
  const door = Math.round((Date.now() - t0) / 1000)
  if (good && lose) {
    await p.evaluate(() => window.__museum.store.getState().setPhase('entered')); await wait(3000)
    await p.evaluate((n) => { window.__was = window.__museum.gl; window.__shut = Infinity; window.__then = n * 1000; window.__was.getContext().getExtension('WEBGL_lose_context').loseContext() }, lose)
    good = await until((x) => x.refused > 0 && x.compiled && x.canvas, 400) && await p.evaluate(() => window.__museum.gl !== window.__was && !window.__museum.gl.getContext().isContextLost())
  }
  good &&= (refuse || lose ? s.refused > 0 : true) && (refuse === 30 ? !!s.notice && !!seen : !s.notice)
  console.log(JSON.stringify({ name, good, door, seconds: Math.round((Date.now() - t0) / 1000), ...s, buttonSeenAt: seen, errors: [...new Set(errors)].slice(0, 4) }))
  if (!good) red = 1
  await b.close()
}
process.exit(red)
