/**
 * Does the picture hold still, and is it drawn at full size? Opens the gallery, and at four poses, and with three
 * pieces in the 3D viewer, counts the pixels that jump from one frame to the next while nothing moves, and while the
 * view turns by far less than a pixel at a time: what jumps then is shimmer, not movement.
 *
 *   npm run build && npx next start -p 3211
 *   node scripts/steady-picture.mjs [base] [outDir] [tier] [name]
 */
import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const [base = 'http://localhost:3211', out = 'scripts/out', tier = 'medium', name = 'here', extra = ''] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const win = process.platform === 'win32'
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? (win ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  headless: true,
  protocolTimeout: 600000,
  args: [...(win ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1536, height: 730, deviceScaleFactor: 1.25 },
})
/** [name, x, z, compass heading, pitch] */
const POSES = [
  ['forecourt', 0, 44, 0, 6],
  ['podiums', 11.6, 4.6, 100, -6],
  ['wine-hall', -16.6, -8.6, 262, -4],
  ['court', 0, 9.5, 0, 2],
]
const PIECES = ['object:team-harvest-guardian', 'object:team-black-ganesha-statue', 'object:elsewhere-wc-kaen-doki-jomon-flame-pot']
const say = (r) => `still ${r.still[0].toFixed(3)} % jump, ${r.still[1].toFixed(2)} % change at all; slow turn ${r.turn[0].toFixed(3)} %, ${r.turn[1].toFixed(2)} %`
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  const page = await browser.newPage()
  // the sun follows the zone of the clock: the same one on every machine
  await page.emulateTimezone('Asia/Kolkata')
  // without the service worker, which answers every request itself and would hide what comes over the network
  await page.setBypassServiceWorker(true)
  page.on('pageerror', (e) => console.log('page error', e.message))
  page.on('console', (m) => /command buffer|out of memory/i.test(m.text()) && console.log('  console:', m.text().slice(0, 200)))
  // three.js announces every renderer to its devtools hook: that is how the viewer's own canvas is reached
  await page.evaluateOnNewDocument(() => {
    const hook = new EventTarget()
    window.__THREE_DEVTOOLS__ = hook
    window.__drawn = new Map()
    hook.addEventListener('observe', (e) => {
      const r = e.detail
      if (!r?.domElement || !r.render) return
      const render = r.render.bind(r)
      r.render = (scene, camera) => {
        if (!r.getRenderTarget()) window.__drawn.set(r.domElement, { r, scene, camera, render })
        return render(scene, camera)
      }
    })
    window.__pixels = (canvas) => {
      const g = canvas.getContext('webgl2')
      const [w, h] = [Math.floor(g.drawingBufferWidth * 0.8), Math.floor(g.drawingBufferHeight * 0.8)]
      const a = new Uint8Array(w * h * 4)
      g.bindFramebuffer(g.FRAMEBUFFER, null)
      g.readPixels(Math.floor(w / 8), Math.floor(h / 8), w, h, g.RGBA, g.UNSIGNED_BYTE, a)
      return a
    }
    /** Shares of pixels (%) that jump clearly between two frames, and that change at all. */
    window.__jump = (a, b) => {
      let n = 0
      let any = 0
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
        if (d > 60) n++
        if (d > 0) any++
      }
      return [n, any].map((v) => (v / (a.length / 4)) * 100)
    }
  })
  const t0 = Date.now()
  let late = 0
  let bytesLate = 0
  let entered = false
  page.on('response', (r) => {
    if (!entered || !/\.glb/.test(r.url()) || r.fromCache()) return
    late++
    bytesLate += Number(r.headers()['content-length'] ?? 0)
  })
  await page.goto(`${base}/gallery?autostart&noarrival&static&noanalytics&quality=${tier}${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 400000, polling: 500 })
  entered = true
  console.log(`${name} ${tier}: entered after ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  await page.evaluate(() => window.__museum.store.getState().setA11y({ reducedMotion: true }))
  // the museum follows the visitor's clock: two runs are only comparable at one fixed hour
  await page.evaluate(() => window.__museum.store.getState().setTimeOfDay('midday'))
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas,.inspect-canvas,.inspect-canvas *{visibility:visible!important}' })
  await wait(4000)
  for (const [id, ...pose] of POSES) {
    await page.evaluate((p) => window.__museum.teleport(...p), pose)
    await wait(id === 'wine-hall' ? 14000 : 7000)
    const r = await page.evaluate(async () => {
      const m = window.__museum
      const canvas = m.gl.domElement
      if (m.gl.getContext().isContextLost()) return null
      const next = () => new Promise((r) => requestAnimationFrame(r))
      const gaps = []
      await next()
      let last = performance.now()
      for (let i = 0; i < 40; i++) {
        await next()
        const n = performance.now()
        gaps.push(n - last)
        last = n
      }
      const run = async (step) => {
        const sum = [0, 0]
        let was = null
        for (let k = 0; k < 9; k++) {
          m.visitor.yaw += step
          await next()
          await next()
          const now = window.__pixels(canvas)
          if (was) window.__jump(was, now).forEach((v, i) => (sum[i] += v / 8))
          was = now
        }
        return sum
      }
      const still = await run(0)
      const turn = await run(0.0003)
      m.visitor.yaw -= 0.0027
      gaps.sort((a, b) => a - b)
      return { still, turn, w: canvas.width, h: canvas.height, gap: gaps[20], tris: m.gl.info.render.triangles }
    })
    await page.screenshot({ path: path.join(out, `${name}-${tier}-${id}.png`) })
    if (!r) {
      console.log(`${name} ${tier} ${id}: LOST, the graphics chip gave up on the picture`)
      process.exitCode = 1
      break
    }
    console.log(`${name} ${tier} ${id}: ${say(r)}; drawn ${r.w} x ${r.h}; ${r.gap.toFixed(0)} ms a frame`)
  }
  console.log(`${name} ${tier}: ${late} model files (${(bytesLate / 1e6).toFixed(1)} MB or more) came over the network after entry`)
  for (const id of process.exitCode ? [] : PIECES) {
    await page.evaluate((id) => window.__museum.store.getState().inspect(id), id)
    await wait(6000)
    const r = await page.evaluate(async () => {
      const canvas = document.querySelector('.inspect-canvas canvas')
      const d = window.__drawn.get(canvas)
      const next = () => new Promise((r) => requestAnimationFrame(r))
      const gaps = []
      let last = performance.now()
      for (let i = 0; i < 40; i++) {
        await next()
        const n = performance.now()
        gaps.push(n - last)
        last = n
      }
      let triangles = 0
      let texture = 0
      d.scene.traverseVisible((o) => {
        if (!o.isMesh || !o.geometry.index) return
        triangles += o.geometry.index.count / 3
        for (const m of [o.material].flat()) if (m.map?.image) texture = Math.max(texture, m.map.image.width)
      })
      const c = d.camera
      const run = (step) => {
        const sum = [0, 0]
        let was = null
        for (let k = 0; k < 9; k++) {
          const [x, z] = [c.position.x, c.position.z]
          c.position.x = x * Math.cos(step) + z * Math.sin(step)
          c.position.z = z * Math.cos(step) - x * Math.sin(step)
          c.quaternion.premultiply(new c.quaternion.constructor().setFromAxisAngle({ x: 0, y: 1, z: 0 }, step))
          c.updateMatrixWorld()
          d.render(d.scene, c)
          const now = window.__pixels(canvas)
          if (was) window.__jump(was, now).forEach((v, i) => (sum[i] += v / 8))
          was = now
        }
        return sum
      }
      gaps.sort((a, b) => a - b)
      return { still: run(0), turn: run(0.0006), w: canvas.width, h: canvas.height, css: canvas.clientWidth, gap: gaps[20], triangles, texture }
    })
    await page.screenshot({ path: path.join(out, `${name}-${tier}-${id.replace('object:', 'viewer-')}.png`) })
    console.log(`${name} ${tier} ${id}: ${say(r)}; drawn ${r.w} x ${r.h} on ${r.css}; ${Math.round(r.triangles)} triangles, ${r.texture} px texture; ${r.gap.toFixed(0)} ms a frame`)
    await page.evaluate(() => window.__museum.store.getState().inspect(null))
    await wait(700)
  }
} finally {
  await browser.close()
}
