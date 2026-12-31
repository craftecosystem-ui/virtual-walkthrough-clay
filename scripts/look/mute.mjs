/**
 * A graphics chip that never answers: does every wait end all the same? At the door, at a change of quality, on foot before a room that is not ready, and after the graphics were taken away.
 *   node scripts/look/mute.mjs <address> [door|quality|foot|loss|late …] [programs|card …]
 * `programs`: no program is ever said to be ready; `card`: no portion of work is ever said to be done. `late`: the programs do come, one every twelve seconds: that is waited for.
 * On the level Low, in software. It ends with an error when a wait does not end within MOST seconds, when nothing was kept silent (then nothing was tried), or when `late` was not waited for.
 */
import pp from 'puppeteer-core'

const [at, ...more] = process.argv.slice(2), wait = (ms) => new Promise((k) => setTimeout(k, ms)), MOST = 420, STEP = 12000, KEPT = 10
const pick = (all) => { const q = more.filter((w) => all.includes(w)); return q.length ? q : all }
let red = 0
for (const way of pick(['door', 'quality', 'foot', 'loss', 'late'])) for (const what of way === 'late' ? ['programs'] : pick(['programs', 'card'])) {
  const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, defaultViewport: { width: 480, height: 300 }, args: ['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage()
  await p.evaluateOnNewDocument((mute, STEP, KEPT) => {
    const G = WebGL2RenderingContext.prototype, sync = G.getSyncParameter, program = G.getProgramParameter, extension = G.getExtension, first = new Map(); window.__mute = mute; window.__refused = 0
    G.getSyncParameter = function (s, w) { return window.__mute === 'card' ? (window.__refused++, this.UNSIGNALED) : sync.call(this, s, w) }
    // software has no extension by which one asks whether a program is ready: here it is told of one. 0x91B1: COMPLETION_STATUS_KHR
    let own = true
    G.getExtension = function (n) { const e = extension.call(this, n); if (n !== 'KHR_parallel_shader_compile' || e) return e; own = false; return { COMPLETION_STATUS_KHR: 0x91b1 } }
    G.getProgramParameter = function (o, w) {
      if (w !== 0x91b1) return program.call(this, o, w)
      if (!window.__mute || window.__mute === 'card') return own ? program.call(this, o, w) : true
      if (window.__mute === 'late') {
        window.__since ??= performance.now()
        if (!first.has(o)) first.set(o, first.size)
        const due = window.__since + Math.min(first.get(o) + 1, KEPT) * STEP
        window.__due = Math.max(window.__due ?? 0, due)
        if (performance.now() >= due) return true
      }
      window.__refused++
      return false
    }
  }, way === 'door' ? what : null, STEP, KEPT)
  await p.goto(`${at}/gallery?noarrival&noanalytics&nolive&lang=en&quality=low`, { waitUntil: 'domcontentloaded', timeout: 300000 })
  const state = () => p.evaluate(() => { const m = window.__museum, s = m?.store.getState(); return s && { phase: s.phase, made: s.sceneCompiled, z: m.visitor.z, other: !!window.__was && m.gl !== window.__was, now: performance.now(), due: window.__due ?? 0 } })
  const until = async (ok, most) => { for (const t = Date.now(); Date.now() - t < most * 1000; await wait(500)) { const s = await state(); if (s && ok(s)) return s } return null }
  let end = null, t0 = Date.now()
  if (way === 'door') end = await until((s) => s.phase !== 'loading', MOST)
  else if (await until((s) => s.made && s.phase !== 'loading', 400)) {
    await p.evaluate((way, what) => {
      const m = window.__museum, st = m.store.getState(); st.setPhase('entered'); document.activeElement?.blur?.(); m.teleport(0, way === 'foot' ? 33 : 40, 0, 0)
      window.__was = m.gl; window.__mute = way === 'late' ? 'late' : what
      if (way === 'quality' || way === 'late') st.setQuality('medium')
      if (way === 'loss') m.gl.getContext().getExtension('WEBGL_lose_context').loseContext()
    }, way, what)
    t0 = Date.now(); await wait(300)
    if (way === 'foot') { await p.keyboard.down('w'); end = await until((s) => s.z <= 30.2, MOST); await p.keyboard.up('w') }
    else { await until((s) => !s.made, 20); end = await until((s) => s.made && (way !== 'loss' || s.other), MOST) }
  }
  const seconds = Math.round((Date.now() - t0) / 1000), refused = await p.evaluate(() => window.__refused)
  const good = !!end && refused > 0 && (way !== 'late' || (end.due > 0 && end.now >= end.due))
  if (!good) red = 1
  console.log(JSON.stringify({ name: 'mute', way, what, good, ended: !!end, seconds, refused, ...(way === 'late' && end ? { before: Math.round((end.due - end.now) / 1000) } : {}) }))
  await Promise.race([b.close(), wait(8000)])
}
process.exit(red)
