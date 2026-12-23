/**
 * Finds surfaces that lie in the same place and flicker through each other: every room is drawn twice in the same
 * instant, the second time with a slightly different depth range. Nothing else in the picture can change, so a pixel
 * that does belongs to two surfaces fighting for it. Marks them red in <out>/fight-<room>-<heading>.png.
 *   node scripts/depth-fight.mjs [base] [outDir] [name]
 */
import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'
import { tsImport } from 'tsx/esm/api'

const { ZONES } = await tsImport('../src/museum/config/layout.ts', import.meta.url)
const [base = 'http://localhost:3199', out = 'scripts/out', name = 'here'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const win = process.platform === 'win32'
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? (win ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
  headless: true,
  protocolTimeout: 300000,
  args: [...(win ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 },
})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let worst = 0
try {
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => {
    const hook = new EventTarget()
    window.__THREE_DEVTOOLS__ = hook
    hook.addEventListener('observe', (e) => {
      const r = e.detail
      if (!r?.domElement || !r.render) return
      const render = r.render.bind(r)
      r.render = (scene, camera) => {
        if (!r.getRenderTarget() && camera.isPerspectiveCamera) window.__last = { r, scene, camera, render }
        return render(scene, camera)
      }
    })
  })
  await page.goto(`${base}/gallery?autostart&noarrival&static&noanalytics&quality=medium`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 240000, polling: 500 })
  await page.evaluate(() => window.__museum.store.getState().setTimeOfDay('midday'))
  await wait(4000)
  const rooms = ZONES.filter((z) => !z.level).map((z) => [z.id, z.spawn.x, z.spawn.z])
  rooms.push(['herd', 7, 5], ['forecourt', 0, 44])
  for (const [id, x, z] of rooms) {
    for (const yaw of [0, 60, 120, 180, 240, 300]) {
      await page.evaluate((x, z, yaw) => window.__museum.teleport(x, z, yaw, -14), x, z, yaw)
      await wait(yaw ? 700 : 5000)
      const r = await page.evaluate(() => {
        const { r, scene, camera, render } = window.__last
        const g = r.getContext()
        const [w, h] = [g.drawingBufferWidth, g.drawingBufferHeight]
        const near = camera.near
        const shot = (k) => {
          camera.near = near * k
          camera.updateProjectionMatrix()
          render(scene, camera)
          const a = new Uint8Array(w * h * 4)
          g.bindFramebuffer(g.FRAMEBUFFER, null)
          g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, a)
          return a
        }
        const a = shot(1)
        const rest = [shot(1.13), shot(1.31)]
        const again = shot(1) // what changes between two equal drawings is not depth
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const ctx = c.getContext('2d')
        const im = ctx.createImageData(w, h)
        let n = 0
        for (let i = 0; i < w * h; i++) {
          const d = (b) => Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2])
          const hit = d(again) < 6 && rest.some((b) => d(b) > 24)
          if (hit) n++
          const o = ((h - 1 - Math.floor(i / w)) * w + (i % w)) * 4
          im.data.set(hit ? [0, 255, 255, 255] : [a[i * 4] / 1.6, a[i * 4 + 1] / 1.6, a[i * 4 + 2] / 1.6, 255], o)
        }
        ctx.putImageData(im, 0, 0)
        return { share: (n / (w * h)) * 100, png: n > w * h * 0.0001 ? c.toDataURL('image/png').split(',')[1] : null }
      })
      worst = Math.max(worst, r.share)
      if (!r.png) continue
      console.log(`${name} ${id} facing ${yaw}: ${r.share.toFixed(3)} % of the picture flickers`)
      fs.writeFileSync(path.join(out, `fight-${name}-${id}-${yaw}.png`), Buffer.from(r.png, 'base64'))
    }
  }
  console.log(`${name}: worst view ${worst.toFixed(3)} %`)
} finally {
  await browser.close()
}
