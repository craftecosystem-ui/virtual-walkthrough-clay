/**
 * The loading screen keeps its size and its place while one waits: through every tip, the phases, the lines "takes a little longer" and the way in without waiting, in every language on a laptop and a phone.
 *   node scripts/look/calm.mjs <address> [--langs=ta,ml] [--pages=4] [--sizes=1536x695,390x844]
 * It looks at the title, the bar and the tip up to ten times a second for 38 s (tips, both lines about the wait, the way in without waiting) and at every change of the scale. It ends with an error when anything grew, shrank or moved.
 */
import fs from 'node:fs'
import pp from 'puppeteer-core'
import { LANGUAGES } from '../../src/museum/i18n/languages.ts'
const [base, ...flags] = process.argv.slice(2), opt = (n, d) => flags.find((f) => f.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d
const LANGS = opt('langs', LANGUAGES.filter((l) => l.shown).map((l) => l.id).join()).split(','), SIZES = opt('sizes', '1536x695,390x844').split(',').map((s) => s.split('x').map(Number)), wait = (ms) => new Promise((k) => setTimeout(k, ms))
fs.mkdirSync('calm-pictures', { recursive: true })
const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--enable-unsafe-swiftshader', '--mute-audio', '--no-sandbox'] })
let red = 0
async function look(lang, [width, height]) {
  const c = await b.createBrowserContext(), p = await c.newPage(), name = `${lang} ${width}x${height}`
  try {
    await p.setViewport({ width, height, hasTouch: width < 500 }); await p.setBypassServiceWorker(true); await p.setRequestInterception(true)
    p.on('request', (r) => (/\.(glb|bin)(\?|$)/.test(r.url()) ? undefined : r.continue())) // the models never arrive, not even by the service worker: so the way in without waiting is offered
    await p.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.__rest ? 0 : raf(f)) })
    await p.goto(`${base}/gallery?quality=medium&noanalytics&noarrival&nolive&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('.ui-entry__title', { timeout: 120000 })
    await p.waitForFunction(() => window.__museum?.store && document.fonts.status === 'loaded', { timeout: 120000, polling: 250 })
    await p.evaluate(() => { window.__rest = true; const st = window.__museum.store, hold = () => { if (st.getState().phase !== 'loading') st.setState({ phase: 'loading' }) }; st.subscribe(hold); hold() }); await wait(1500)
    const r = await p.evaluate(async () => {
      const seen = [], tips = new Set(), waits = new Set(), t0 = performance.now()
      while (performance.now() - t0 < 38000) {
        const of = (q) => { const e = document.querySelector(q); if (!e) return []; const { left, top, width, height } = e.getBoundingClientRect(); return [left, top, width, height].map((v) => Math.round(v * 2) / 2) }
        seen.push(JSON.stringify([of('.ui-entry__title'), of('.ui-progress__track'), of('.ui-entry__tip'), document.querySelector('.ui-entry__inner').style.zoom || '1']))
        for (const [set, q] of [[tips, '.ui-entry__tip-text .is-on, .ui-entry__tip-text:not(:has(span))'], [waits, '.ui-entry__wait .is-on, .ui-entry__wait:not(:has(span))']]) for (const e of document.querySelectorAll(q)) if (getComputedStyle(e).visibility !== 'hidden') set.add(e.textContent.trim())
        await new Promise((k) => setTimeout(k, 100))
      }
      const parts = seen.map((s) => JSON.parse(s)), least = (f) => Math.min(...parts.map(f)), most = (f) => Math.max(...parts.map(f)), span = (f) => +(most(f) - least(f)).toFixed(1)
      return { looks: seen.length, changes: seen.filter((s, n) => n && s !== seen[n - 1]).length, title: span((q) => q[0][3]), titleMoves: span((q) => q[0][1]), bar: span((q) => q[1][2]), tipMoves: span((q) => q[2][1]), scales: [least((q) => +q[3]), most((q) => +q[3])].map((v) => +v.toFixed(3)), tips: tips.size, waits: waits.size, button: !!document.querySelector('.ui-entry__skip')?.checkVisibility({ visibilityProperty: true }) }
    })
    const good = !r.changes && r.tips >= 3 && r.button && r.waits >= 1 && r.looks > 40
    if (!good) red = 1
    if (!good || ['en', 'ta', 'ur'].includes(lang)) await p.screenshot({ path: `calm-pictures/${name.replace(' ', '-')}.png` })
    console.log(JSON.stringify({ name: 'calm', of: name, good, ...r }))
  } catch (e) { red = 1; console.log(JSON.stringify({ name: 'calm', of: name, good: false, error: e.message.slice(0, 200) })) } finally { await c.close().catch(() => {}) }
}
const todo = SIZES.flatMap((s) => LANGS.map((l) => [l, s]))
await Promise.all(Array.from({ length: +opt('pages', 4) }, async () => { while (todo.length) await look(...todo.shift()) }))
await Promise.race([b.close(), wait(8000)]); process.exit(red)
