/**
 * The film behind the first picture of the home page: slow moves of the camera through the pavilion, one going over into the next, and the last into the first.
 *   node scripts/look/hero-film.mjs shot <name> [out] [base]     one shot, as out/<name>.mkv and three pictures of it to look at
 *   node scripts/look/hero-film.mjs join [out] [names …]         all of them, as out/hero.webm, out/hero.mp4 and out/hero-film.jpg (the film's first picture, so that the still goes over into it unseen)
 * Needs ffmpeg, and for a shot Chrome with a graphics chip. The page's clock moves only by our steps, so nothing stutters however long a picture takes to draw.
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const FPS = 30
const SECONDS = 5.4
/** A shot goes over into the next for this long. */
const OVER = 1.2
const W = 1920
const H = 1080

/** `from` and `to`: x, height, z, compass yaw, pitch, field of view. */
export const SHOTS = {
  court: { tod: 'golden', from: [0, 1.25, 11.2, 352, 4, 58], to: [0, 2.5, 8.4, 4, 15, 60] },
  approach: { tod: 'golden', from: [-5, 1.8, 68, 5, 7, 52], to: [-1.5, 2.6, 54, 1, 9, 54] },
  dome: { tod: 'midday', from: [0, 1.6, 8.2, 350, 34, 66], to: [0, 1.9, 6.4, 372, 58, 70] },
  herd: { tod: 'golden', from: [7.2, 1.55, 1.6, 86, 5, 56], to: [8.3, 1.75, -0.6, 98, 8, 56] },
  women: { tod: 'golden', from: [4.2, 1.6, -7.2, 24, 4, 58], to: [6, 1.7, -8.6, 38, 6, 58] },
  wine: { tod: 'golden', from: [-14.3, 1.6, -11.9, 221, 2, 58], to: [-16.6, 1.6, -9.3, 217, 3, 58] },
  serpentine: { tod: 'golden', from: [-12.5, 1.6, -14.9, 50, 2, 60], to: [-10.6, 1.6, -16.4, 56, 3, 60] },
  red: { tod: 'golden', from: [23.4, 1.6, -7.7, 70, 18, 64], to: [24.6, 2.1, -8.1, 75, 26, 66] },
  fire: { tod: 'dusk', from: [9.6, 1.6, 20.1, 141, 2, 54], to: [11, 1.7, 21.8, 146, 1, 54] },
  lotus: { tod: 'golden', from: [6.6, 1.5, 7.4, 318, -4, 50], to: [3.4, 1.7, 8.9, 339, 1, 50] },
  night: { tod: 'night', festival: true, from: [1.6, 1.5, 10.8, 350, 6, 60], to: [-1.2, 1.9, 9.6, 8, 11, 60] },
}

const ff = (...a) => {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('ffmpeg failed')
}

async function shoot(name, out, base) {
  const s = SHOTS[name]
  if (!s) throw new Error(`no shot "${name}"`)
  const { default: puppeteer } = await import('puppeteer-core')
  const dir = path.join(out, `pictures-${name}`)
  fs.mkdirSync(dir, { recursive: true })
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    headless: true,
    protocolTimeout: 1_500_000,
    args: ['--mute-audio', '--no-sandbox', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', `--use-angle=${process.env.ANGLE ?? 'metal'}`],
  })
  const p = await b.newPage()
  p.on('pageerror', (e) => console.warn('  [page]', String(e).slice(0, 200)))
  await p.emulateTimezone('Asia/Kolkata')
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 1.5 })
  await p.evaluateOnNewDocument(() => {
    const raf = window.requestAnimationFrame.bind(window)
    const caf = window.cancelAnimationFrame.bind(window)
    const now = performance.now.bind(performance)
    const date = Date.now
    const film = (window.__film = { on: false, t: 0, d: 0, q: new Map(), id: 1e9 })
    window.requestAnimationFrame = (f) => {
      if (film.on) {
        film.q.set(++film.id, f)
        return film.id
      }
      const id = raf((t) => (film.on ? film.q.set(id, f) : f(t)))
      return id
    }
    window.cancelAnimationFrame = (id) => {
      film.q.delete(id)
      caf(id)
    }
    performance.now = () => (film.on ? film.t : now())
    Date.now = () => (film.on ? Math.round(film.d + film.t) : date())
    film.start = () => {
      film.t = now()
      film.d = date() - film.t
      film.on = true
    }
    film.step = (ms) => {
      film.t += ms
      const l = [...film.q.values()]
      film.q.clear()
      for (const f of l) f(film.t)
    }
  })
  await p.goto(`${base}/gallery?autostart&noarrival&shots&quality=high&noanalytics&nolive&lang=en`, { waitUntil: 'domcontentloaded', timeout: 300_000 })
  await p.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled !== false, { timeout: 600_000, polling: 500 })
  await new Promise((r) => setTimeout(r, 6000))
  await p.evaluate((v) => {
    const s = window.__museum.store.getState()
    s.setWeather?.('clear')
    s.setFestival?.(v.festival ? 'on' : 'off')
    s.setTimeOfDay(v.tod)
    s.setMapOpen?.(false)
    window.__museum.view(...v.from)
  }, s)
  await new Promise((r) => setTimeout(r, 4000))
  await p.waitForFunction(() => !window.__atmos || !window.__atmos.sunState.moving, { timeout: 60_000, polling: 300 }).catch(() => console.log('  the sun still moves'))
  // the works come one by one: wait until nothing has been fetched for a while
  await p.waitForNetworkIdle({ idleTime: 8000, timeout: 240_000 }).catch(() => console.log('  the line is still busy'))
  await p.waitForFunction(() => window.__museum.store.getState().sceneCompiled !== false, { timeout: 300_000, polling: 500 })
  await new Promise((r) => setTimeout(r, 5000))
  console.log(name, 'canvas', await p.evaluate(() => `${window.__museum.gl.domElement.width}x${window.__museum.gl.domElement.height}`))
  await p.addStyleTag({ content: 'nextjs-portal { display: none !important; } #root > *:not(.museum-canvas), body > *:not(#root) { visibility: hidden !important; } .museum-canvas, .museum-canvas * { visibility: visible !important; }' })
  await p.screenshot({ path: path.join(out, `${name}-0.jpg`), type: 'jpeg', quality: 92 })
  const n = Math.round((process.env.FRAMES ?? FPS * SECONDS))
  /** On High the last pass leaves nothing in the canvas to read: then the page itself is photographed. */
  let photograph = false
  const turn = ((((s.to[3] - s.from[3]) % 360) + 540) % 360) - 180
  await p.evaluate(() => window.__film.start())
  for (let i = -30; i < n; i++) {
    // an even move: the shots go over into one another while they move
    const k = Math.max(0, i) / (n - 1)
    const pose = s.from.map((a, j) => a + (j === 3 ? turn : s.to[j] - a) * k)
    const jpg = await p.evaluate(
      (v, w, h, keep) => {
        window.__museum.view(...v)
        window.__film.step(1000 / 60)
        window.__film.step(1000 / 60)
        if (!keep) return ''
        const c = (window.__paper ??= Object.assign(document.createElement('canvas'), { width: w, height: h }))
        const g = c.getContext('2d')
        g.imageSmoothingQuality = 'high'
        g.drawImage(document.querySelector('.museum-canvas canvas'), 0, 0, w, h)
        const d = g.getImageData(0, 0, w, h).data
        let light = 0
        for (let q = 0; q < d.length; q += 4004) light += d[q] + d[q + 1] + d[q + 2]
        if (light < 2000) return 'black'
        return c.toDataURL('image/jpeg', 0.97).split(',')[1]
      },
      pose,
      W,
      H,
      i >= 0 && !photograph,
    )
    if (jpg === 'black') photograph = true
    if (i >= 0 && photograph) {
      // what the step has drawn is on the screen with the next picture of the browser
      await p.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 97 })
      if (i === 0) console.log('  photographing the page')
    } else if (i >= 0) fs.writeFileSync(path.join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(jpg, 'base64'))
    if (i % 40 === 0) console.log('  picture', i, 'of', n)
  }
  await b.close()
  ff('-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-c:v', 'libx264', '-crf', '8', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-vf', 'scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', path.join(out, `${name}.mkv`))
  for (const [i, k] of [0, n >> 1, n - 1].entries()) fs.copyFileSync(path.join(dir, `${String(k).padStart(4, '0')}.jpg`), path.join(out, `${name}-${i + 1}.jpg`))
  fs.rmSync(dir, { recursive: true })
}

function join(out, names) {
  // it begins a little after the beginning of the first shot, and ends by going over into that beginning
  const all = [...names, names[0]]
  const inputs = all.flatMap((n) => ['-i', path.join(out, `${n}.mkv`)])
  const parts = all.map((_, i) => `[${i}]${i === names.length ? `trim=duration=${OVER},` : ''}settb=AVTB,setpts=PTS-STARTPTS[s${i}]`)
  let was = 's0'
  for (let i = 1; i < all.length; i++) {
    parts.push(`[${was}][s${i}]xfade=transition=fade:duration=${i === names.length ? OVER - 0.04 : OVER}:offset=${(i * (SECONDS - OVER)).toFixed(3)}[x${i}]`)
    was = `x${i}`
  }
  const whole = path.join(out, 'whole.mkv')
  const long = names.length * (SECONDS - OVER)
  const told = ['-an', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
  ff(...inputs, '-filter_complex', `${parts.join(';')};[${was}]trim=start=${OVER}:duration=${long},setpts=PTS-STARTPTS,format=yuv420p[v]`, '-map', '[v]', '-r', String(FPS), '-c:v', 'ffv1', ...told, whole)
  const log = path.join(out, 'log')
  const rate = process.env.RATE ?? '2600k'
  for (const n of ['1', '2']) ff('-i', whole, '-c:v', 'libvpx-vp9', '-b:v', rate, '-pass', n, '-passlogfile', log, '-row-mt', '1', '-threads', '4', '-tile-columns', '2', '-g', '240', '-quality', 'good', '-cpu-used', n === '1' ? '4' : '2', ...told, ...(n === '1' ? ['-f', 'null', '/dev/null'] : [path.join(out, 'hero.webm')]))
  for (const n of ['1', '2']) ff('-i', whole, '-c:v', 'libx264', '-b:v', rate, '-maxrate', '6000k', '-bufsize', '9000k', '-preset', 'slower', '-aq-mode', '3', '-pass', n, '-passlogfile', `${log}4`, ...told, ...(n === '1' ? ['-f', 'null', '/dev/null'] : ['-movflags', '+faststart', path.join(out, 'hero.mp4')]))
  ff('-i', whole, '-frames:v', '1', '-q:v', '3', '-pix_fmt', 'yuvj420p', path.join(out, 'hero-film.jpg'))
  ff('-i', path.join(out, 'hero.webm'), '-vf', `fps=1,scale=480:-1,tile=6x${Math.ceil(long / 6)}`, '-frames:v', '1', path.join(out, 'film-sheet.jpg'))
  fs.rmSync(whole)
  for (const f of ['hero.webm', 'hero.mp4']) console.log(f, `${(fs.statSync(path.join(out, f)).size / 1048576).toFixed(2)} MB, ${long.toFixed(1)} s`)
}

const [what, ...rest] = process.argv.slice(2)
if (what === 'shot') {
  const [name, out = 'out', base = 'https://clay-traditions.vercel.app'] = rest
  fs.mkdirSync(out, { recursive: true })
  await shoot(name, out, base.replace(/\/+$/, ''))
} else if (what === 'join') join(rest[0] ?? 'out', rest.slice(1))
