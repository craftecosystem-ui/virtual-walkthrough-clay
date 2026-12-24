/**
 * The visitor's own sun at five places: Kharagpur, Chennai, London, Sydney and Tromsø, each on the longest day there, with
 * the browser's clock, zone and location set to the place. Takes the offer, the day dial, the court from above and the patch
 * with its hour mark close by; and once a refusal, and both panels on a phone. Fails when a request carries the location,
 * when it is kept anywhere but under its key, when forgetting leaves it, or when a page error comes.
 *
 *   npm run build && npx next start -p 3211
 *   node scripts/sun-places.mjs [--base http://localhost:3211] [--out scripts/out/sun] [--quality medium] [--only London,Tromsø]
 */
import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const args = process.argv.slice(2)
const opt = (name, def) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : def)
const base = opt('base', 'http://localhost:3211')
const out = opt('out', 'scripts/out/sun')
const quality = opt('quality', 'medium')
const PLACES = [
  { name: 'Kharagpur', zone: 'Asia/Kolkata', latitude: 22.31962, longitude: 87.30968, now: '2026-06-21T05:00:00Z' },
  { name: 'Chennai', zone: 'Asia/Kolkata', latitude: 13.08268, longitude: 80.27072, now: '2026-06-21T05:00:00Z' },
  { name: 'London', zone: 'Europe/London', latitude: 51.50735, longitude: -0.12776, now: '2026-06-21T10:00:00Z' },
  { name: 'Sydney', zone: 'Australia/Sydney', latitude: -33.86882, longitude: 151.2093, now: '2026-12-21T00:00:00Z' },
  { name: 'Tromsø', zone: 'Europe/Oslo', latitude: 69.64921, longitude: 18.95532, now: '2026-06-21T09:00:00Z' },
].filter((p) => opt('only', '') === '' || opt('only', '').split(',').includes(p.name))
/** Middle of the two rims the light must clear (APERTURE_Y in config/spectacleObjects/court.ts). */
const APERTURE_Y = 21.3
const KEY = 'clay.place.v1'

fs.mkdirSync(out, { recursive: true })
const win = process.platform === 'win32'
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? (win ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  headless: true,
  protocolTimeout: 600000,
  args: [...(win ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const wrong = []
const fault = (s) => {
  wrong.push(s)
  console.log(`  WRONG ${s}`)
}
const tenth = (v) => String(Math.round(v * 10) / 10)

/** The gallery, entered, in a fresh profile standing at the place. */
async function enter(place, { allowed = true, width = 1280, height = 800 } = {}) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  await page.setViewport({ width, height })
  await page.setBypassServiceWorker(true)
  await page.emulateTimezone(place.zone)
  await context.setPermission(new URL(base).origin, { permission: { name: 'geolocation' }, state: allowed ? 'granted' : 'denied' })
  await page.setGeolocation({ latitude: place.latitude, longitude: place.longitude })
  await page.evaluateOnNewDocument((now) => {
    const Real = Date
    const shift = Real.parse(now) - Real.now()
    window.Date = class extends Real {
      constructor(...a) {
        if (a.length) super(...a)
        else super(Real.now() + shift)
      }
      static now() {
        return Real.now() + shift
      }
    }
  }, place.now)
  page.on('pageerror', (e) => fault(`${place.name}: ${e.message}`))
  const has = (text, v) => new RegExp(`(^|[^\\d.])${v.replace(/[.]/g, '\\.')}(?!\\d)`).test(text)
  // the exact numbers, or both rounded ones together: one alone may be the visitor's step on the museum's floor
  const carries = (text) => [place.latitude, place.longitude].some((v) => text.includes(String(v))) || [place.latitude, place.longitude].every((v) => has(text, tenth(v))) || text.includes(KEY)
  let sent = 0
  await page.setRequestInterception(true)
  page.on('request', (r) => {
    const url = r.url()
    if (/^(data|blob):/.test(url)) return void r.continue()
    sent++
    const pathname = new URL(url).pathname
    if (carries(`${url} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`)) fault(`${place.name}: a request to ${pathname} carries the location`)
    // the museum's own server is played here, so that the visit's reports are really sent, and read
    if (pathname === '/api/health') return void r.respond({ status: 200, contentType: 'application/json', body: '{"ok":true,"version":"0"}' })
    if (pathname.startsWith('/api/')) return void r.respond({ status: /analytics|errors/.test(pathname) ? 200 : 404, contentType: 'application/json', body: '{}' })
    r.continue()
  })
  await page.goto(`${base}/gallery?autostart&noarrival&quality=${quality}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 400000, polling: 500 })
  return { page, context, carries, sent: () => sent }
}
const press = (page, selector) =>
  page.evaluate((s) => {
    const b = document.querySelector(s)
    if (!b) throw new Error(`nothing at ${s}`)
    b.click()
  }, selector)
const kept = (page) => page.evaluate((k) => localStorage.getItem(k), KEY)
const settled = async (page) => {
  await wait(500)
  await page.waitForFunction(() => !window.__atmos || !window.__atmos.sunState.moving, { timeout: 60000, polling: 200 })
  await wait(1500)
}
const DIAL = '.ui-atmos > .ui-icon-btn'
const PLACE = '.ui-atmos__place button'
const OFFER = '.ui-atmos-toast .ui-btn'

try {
  for (const place of PLACES) {
    console.log(place.name)
    const { page, context, carries, sent } = await enter(place)
    const shot = (name) => page.screenshot({ path: path.join(out, `${place.name}-${name}.png`) })
    await page.waitForSelector(OFFER, { timeout: 30000 })
    if (await kept(page)) fault(`${place.name}: kept before the press`)
    await shot('offer')
    await press(page, OFFER)
    await page.waitForFunction((k) => localStorage.getItem(k), { timeout: 20000 }, KEY)
    await settled(page)
    await shot('answer')
    const all = await page.evaluate(() => [localStorage, sessionStorage].flatMap((s) => Object.entries({ ...s })))
    const copy = await kept(page)
    if (copy !== `{"lat":${tenth(place.latitude)},"lon":${tenth(place.longitude)}}`) fault(`${place.name}: kept as ${copy}`)
    for (const [k, v] of all) if (k !== KEY && carries(v)) fault(`${place.name}: kept in ${k} too`)
    await press(page, DIAL)
    await wait(500)
    await shot('dial')
    await press(page, DIAL)

    // at the full hour nearest to solar noon, and the next
    await page.evaluate(() => window.__museum.store.getState().setTimeOfDay('midday'))
    const noon = Math.round(await page.evaluate(() => window.__museum.store.getState().dayHours))
    for (const h of [noon, noon + 1]) {
      await page.evaluate((h) => window.__museum.store.getState().setDayHours(h), h)
      await page.evaluate(() => window.__museum.view(0, 17, 0.01, 0, -89, 100))
      await settled(page)
      await shot(`${h}h-court`)
      const at = await page.evaluate((y) => {
        const l = window.__atmos.ATMOS.uAtmosSun.value
        return [(-l.x * y) / l.y, (-l.z * y) / l.y]
      }, APERTURE_Y)
      const r = Math.hypot(...at)
      console.log(`  ${h}:00  the light's middle at x ${at[0].toFixed(2)}, z ${at[1].toFixed(2)}, ${r.toFixed(1)} m from the centre`)
      if (r < 14.5) {
        await page.evaluate(([x, z]) => window.__museum.view(x, 7, z + 0.01, 0, -89, 55), at)
        await settled(page)
        await shot(`${h}h-mark`)
      }
    }
    await page.evaluate(() => window.__museum.unview())
    await press(page, DIAL)
    await wait(300)
    await press(page, PLACE)
    await wait(500)
    await shot('forgotten')
    if (await kept(page)) fault(`${place.name}: still kept after forgetting`)
    // the last reports go out as the page closes
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await wait(1000)
    console.log(`  ${sent()} requests looked through`)
    await context.close()
  }
  if (PLACES.length) {
    const place = PLACES[0]
    console.log('refused')
    const no = await enter(place, { allowed: false })
    await no.page.waitForSelector(OFFER, { timeout: 30000 })
    await press(no.page, OFFER)
    await wait(1500)
    await no.page.screenshot({ path: path.join(out, 'refused.png') })
    if (await kept(no.page)) fault('refused, and kept')
    await no.context.close()
    console.log('phone')
    const small = await enter(place, { width: 360, height: 740 })
    await small.page.waitForSelector(OFFER, { timeout: 30000 })
    await small.page.screenshot({ path: path.join(out, 'phone-offer.png') })
    await press(small.page, OFFER)
    await wait(1500)
    await press(small.page, DIAL)
    await wait(500)
    await small.page.screenshot({ path: path.join(out, 'phone-dial.png') })
    await small.context.close()
  }
} finally {
  await browser.close()
}
console.log(wrong.length ? `${wrong.length} wrong` : `nothing wrong; pictures in ${out}`)
process.exitCode = wrong.length ? 1 : 0
