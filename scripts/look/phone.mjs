/**
 * On a phone, also where a language runs from right to left: every menu of the bar opens within the screen with nothing over what is tapped, and the line that names the work nearby stands clear of the bar.
 *   node scripts/look/phone.mjs <address>
 * The accounts' own button is there only where the server has a database: here its answer is played. Pictures in the folder phone-pictures.
 */
import fs from 'node:fs'
import pp from 'puppeteer-core'

const at = process.argv[2], wait = (ms) => new Promise((k) => setTimeout(k, ms))
fs.mkdirSync('phone-pictures', { recursive: true })
let bad = 0
const say = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`) }
const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const [lang, w, h] of [['ur', 390, 844], ['ks', 390, 844], ['sd', 390, 844], ['hi', 390, 844], ['en', 390, 844], ['ur', 360, 640]]) {
  const c = await b.createBrowserContext(), p = await c.newPage(), tag = `${lang}, ${w} wide`
  await p.setViewport({ width: w, height: h, hasTouch: true, isMobile: true }); await p.setRequestInterception(true)
  p.on('request', (r) => { const u = new URL(r.url()); if (/\.(glb|bin)$/.test(u.pathname)) return; if (u.pathname === '/api/health') return r.respond({ contentType: 'application/json', body: '{"ok":true,"version":"0"}' }); return r.continue() }) // the models never arrive
  await p.goto(`${at}/gallery?noanalytics&noarrival&nolive&quality=low&lang=${lang}`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await p.waitForFunction(() => window.__museum?.store && document.querySelector('.ui-entry__title'), { timeout: 240000, polling: 250 })
  // it is the page that is looked at, not the picture: nothing is drawn, and the visitor is let in at once
  await p.evaluate(() => { const m = window.__museum; if (m.gl) m.gl.render = () => {}; m.store.setState({ phase: 'entered', sceneCompiled: true, online: true, nearby: { kind: 'exhibit', id: 'harvest-guardian', title: 'The harvest guardian with a long name' } }) })
  await wait(2500)
  await p.evaluate(() => { const m = window.__museum.store, on = () => m.getState().online || m.setState({ online: true }); m.subscribe(on); on() }); await wait(500)
  const boxes = await p.evaluate(() => { const box = (e) => { const q = e?.getBoundingClientRect(); return q ? [q.left, q.right, q.top, q.bottom].map(Math.round) : null }; const m = window.__museum.store; if (!m.getState().nearby) m.setState({ nearby: { kind: 'exhibit', id: 'harvest-guardian', title: 'The harvest guardian with a long name' } }); return { line: box(document.querySelector('.ui-prompt')), seen: !!document.querySelector('.ui-prompt.is-visible'), bar: box(document.querySelector('.ui-hud__actions')), account: !!document.querySelector('.ui-account__chip'), name: box(document.querySelector('.ui-hud__name')) } })
  await p.screenshot({ path: `phone-pictures/line-${lang}-${w}.png` })
  const over = (a, q) => a && q && a[0] < q[1] && q[0] < a[1] && a[2] < q[3] && q[2] < a[3]
  say(boxes.line && boxes.bar && boxes.account && !over(boxes.line, boxes.bar) && !over(boxes.line, boxes.name) && boxes.line[0] >= 0 && boxes.line[1] <= w, `${tag}: the work nearby at ${boxes.line}, the bar at ${boxes.bar}${boxes.seen ? '' : ' (not shown just now)'}${boxes.account ? '' : ', no account button'}`)
  await p.evaluate(() => { window.__museum.store.setState({ nearby: null }); window.__menus = () => [...document.querySelectorAll('.ui-hud [aria-haspopup]')] })
  const count = await p.evaluate(() => window.__menus().length)
  say(count >= 4, `${tag}: ${count} menus in the bar`)
  for (let k = 0; k < count; k++) {
    await p.evaluate((k) => { const m = window.__menus()[k]; if (m.closest('.ui-hud__fold') && !document.querySelector('.ui-hud__fold.is-open')) document.querySelector('.ui-hud__actions .ui-hud__phone-only[aria-expanded]').click(); }, k)
    await wait(400)
    await p.evaluate((k) => window.__menus()[k].click(), k)
    await wait(700)
    const r = await p.evaluate((k) => {
      const m = window.__menus()[k], name = m.ariaLabel ?? m.textContent, e = [...document.querySelectorAll('.ui-quality__menu, .ui-daydial, [role="dialog"]')].find((q) => q.checkVisibility() && q.getBoundingClientRect().width > 60)
      if (!e) return { name, none: true }
      const b = e.getBoundingClientRect(), covered = [...e.querySelectorAll('button, a, input')].map((q) => { const s = q.getBoundingClientRect(), y = s.top + s.height / 2, x = s.left + s.width / 2; if (!s.width || y < b.top || y > b.bottom || y > innerHeight || q.closest('.ui-tongues') && (y > q.closest('.ui-tongues').getBoundingClientRect().bottom || y < q.closest('.ui-tongues').getBoundingClientRect().top)) return false; const top = document.elementFromPoint(x, y); return top?.closest('.ui-hud, .ui-prompt, .ui-hint, .ui-atmos-toast') && !e.contains(top) && `${q.textContent.trim().slice(0, 14)} by ${top?.className || top?.tagName}` }).filter(Boolean)
      return { name, box: [b.left, b.right, b.top, b.bottom].map(Math.round), covered }
    }, k)
    await p.screenshot({ path: `phone-pictures/menu-${lang}-${w}-${k}.png` })
    say(!r.none && r.box[0] >= 0 && r.box[1] <= w && r.box[2] >= 0 && r.box[3] <= h && !r.covered.length, `${tag}, "${r.name}": ${r.none ? 'nothing opened' : `from ${r.box[0]} to ${r.box[1]} across, ${r.box[2]} to ${r.box[3]} down${r.covered.length ? `, covered: ${r.covered.join('; ')}` : ''}`}`)
    await p.keyboard.press('Escape'); await wait(400)
    await p.keyboard.press('Escape'); await wait(200)
  }
  await c.close()
}
await Promise.race([b.close(), wait(8000)])
process.exit(bad ? 1 : 0)
