/**
 * A visitor's first minute, by hand: the loading screen counts the models and can be left early; a click on the floor
 * leaves its mark and walks there, round what stands between; Auto never draws under the page's own size, and a level
 * picked by hand takes the full picture back; what was cut down for Low is whole again on a higher level.
 *   node scripts/visit-test.mjs [base] [outDir]
 */
import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const [base = 'http://localhost:3199', out = 'scripts/out'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const win = process.platform === 'win32'
const launch = () => puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? (win ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  headless: true,
  protocolTimeout: 600000,
  args: [...(win ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1536, height: 730, deviceScaleFactor: 1.25 },
})
let browser = await launch()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let wrong = 0
const say = (ok, text) => {
  console.log(ok ? 'ok   ' : 'WRONG', text)
  if (!ok) wrong++
}
const entered = (page) =>
  page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 240000, polling: 500 }).catch(async (e) => {
    const state = await page.evaluate(() => ({ phase: window.__museum?.store.getState().phase, compiled: window.__museum?.store.getState().sceneCompiled, tier: window.__museum?.store.getState().tier, team: window.__teamModels?.(), text: document.body.innerText.slice(0, 300) }))
    console.log('WRONG never opened:', JSON.stringify(state))
    throw e
  })
try {
  // 1. a slow line: the figures, and the way out
  {
    const context = await browser.createBrowserContext()
    const page = await context.newPage()
    await page.emulateNetworkConditions({ download: 2.5e6, upload: 1e6, latency: 40 })
    await page.goto(`${base}/gallery?static&noarrival&noanalytics&quality=medium`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    const skip = await page.waitForSelector('.ui-entry__skip', { visible: true, timeout: 60000 }).catch(() => null)
    const figure = await page.$eval('.ui-progress__pct', (e) => e.textContent).catch(() => '')
    await page.screenshot({ path: path.join(out, 'visit-loading.png') })
    say(!!skip && /\d+ \/ \d+ MB/.test(figure), `the loading screen says "${figure}" and offers to go in`)
    await page.emulateNetworkConditions(null)
    await skip?.evaluate((b) => b.click())
    const ready = await page.waitForSelector('.ui-entry__enter', { timeout: 240000 }).catch(() => null)
    say(!!ready, 'after "Enter without waiting" the door opens')
    await context.close()
  }
  // 2. clicks on the floor
  const page = await browser.newPage()
  page.on('pageerror', (e) => say(false, `page error: ${e.message}`))
  await page.goto(`${base}/gallery?static&autostart&noarrival&noanalytics&quality=medium`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await entered(page)
  await wait(5000)
  const at = () => page.evaluate(() => ({ x: window.__museum.visitor.x, z: window.__museum.visitor.z, t: window.__museum.visitor.walkTarget && { x: window.__museum.visitor.walkTarget.x, z: window.__museum.visitor.walkTarget.z, via: window.__museum.visitor.walkTarget.via?.length ?? 0 } }))
  let round = 0
  let straight = 0
  for (const pose of [[0, 30.5, 0, -14], [6, 7, 20, -14], [7, 5, -20, -14]]) {
    for (const [fx, fy] of [[0.3, 0.62], [0.5, 0.6], [0.7, 0.62], [0.7, 0.55], [0.8, 0.6], [0.8, 0.7]]) {
      await page.evaluate((p) => {
        window.__museum.store.getState().select(null)
        window.__museum.teleport(...p)
      }, pose)
      await wait(500)
      await page.mouse.move(1536 * fx, 730 * fy)
      await wait(150)
      await page.mouse.click(1536 * fx, 730 * fy)
      await wait(260)
      const from = await at()
      const picked = await page.evaluate(() => window.__museum.store.getState().selection)
      if (!from.t || picked) {
        console.log(`      ${pose} at ${fx}, ${fy}: ${picked ? `picked ${JSON.stringify(picked)}` : 'no walk'}`)
        continue
      }
      if (from.t.via && !round) await page.screenshot({ path: path.join(out, 'visit-ripple-round.png') })
      if (!from.t.via && !straight) await page.screenshot({ path: path.join(out, 'visit-ripple.png') })
      from.t.via ? round++ : straight++
      await page.waitForFunction(() => !window.__museum.visitor.walkTarget, { timeout: 60000, polling: 100 })
      const end = await at()
      const miss = Math.hypot(end.x - from.t.x, end.z - from.t.z)
      say(miss < 0.15, `a click walks ${Math.hypot(from.t.x - pose[0], from.t.z - pose[1]).toFixed(1)} m, ${from.t.via} corners, ends ${miss.toFixed(2)} m from the mark`)
    }
  }
  say(round > 0 && straight > 0, `${straight} straight walks, ${round} round something`)
  say(await page.evaluate(() => !document.pointerLockElement), 'the pointer is free')
  // 3. Auto and the levels
  const width = () => page.evaluate(() => window.__museum.gl.domElement.width)
  await page.evaluate(() => window.__museum.store.getState().setQuality('auto'))
  await wait(3000)
  await entered(page)
  await wait(20000)
  const auto = await width()
  const tier = await page.evaluate(() => window.__museum.store.getState().tier)
  say(tier === 'low' || auto >= 1536, `Auto (${tier}) draws ${auto} pixels across a page of 1536`)
  await page.evaluate((t) => window.__museum.store.getState().setQuality(t), tier)
  await wait(1500)
  const pinned = await width()
  say(pinned === (tier === 'low' ? 1536 : 1920), `the same level picked by hand draws ${pinned}`)
  const lost = await page.evaluate(() => window.__museum.gl.getContext().isContextLost())
  say(!lost, `after Auto and the change of level the graphics chip ${lost ? 'has given up on' : 'still draws'} the picture`)
  // 4. (a browser of its own: one whose graphics chip gave up once may refuse 3D from then on) Low cuts the pieces' textures down for a phone; Medium must have them whole
  await browser.close()
  browser = await launch()
  const low = await browser.newPage()
  await low.evaluateOnNewDocument(() => {
    window.__scenes = new Set()
    const hook = new EventTarget()
    window.__THREE_DEVTOOLS__ = hook
    hook.addEventListener('observe', (e) => {
      const r = e.detail
      if (!r?.domElement || !r.render) return
      const render = r.render.bind(r)
      r.render = (scene, camera) => {
        if (r.domElement.closest?.('.inspect-canvas')) {
          window.__scenes.add(scene)
        }
        return render(scene, camera)
      }
    })
  })
  await low.goto(`${base}/gallery?static&autostart&noarrival&noanalytics&quality=low`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await entered(low)
  const read = (p) =>
    p.evaluate(async () => {
      const st = window.__museum.store.getState()
      window.__scenes.clear()
      st.inspect('object:team-harvest-guardian')
      await new Promise((r) => setTimeout(r, 7000))
      let w = 0
      window.__scenes.forEach((s) => s.traverse((o) => [o.material].flat().forEach((m) => m?.map?.image && (w = Math.max(w, m.map.image.width)))))
      st.inspect(null)
      return w
    })
  const small = await read(low)
  await low.evaluate(() => window.__museum.store.getState().setQuality('medium'))
  await wait(3000)
  await entered(low)
  await wait(3000)
  const whole = await read(low)
  say(whole > small && whole >= 2048, `a piece's texture: ${small} px on Low, ${whole} px after changing to Medium`)
} finally {
  await browser.close()
}
process.exitCode = wrong ? 1 : 0
