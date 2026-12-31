/**
 * Somebody who has never been here comes in on a really slow line, held back by the system itself (tc), so that the browser speaks with the real hosts as it always does. Linux, and root for the line.
 *   node scripts/look/slow-line.mjs <address> [low|medium] [megabits a second] [minutes at most] [name]
 * Looks every ten seconds (so its seconds are right to ten) and prints what has come over the line and how many files were asked of whom; at the end the seconds to "Enter", the files asked for at both homes or twice, and what the page complained of.
 * With the name "press" it presses "Enter without waiting" once, as soon as it is there, goes to Gallery A by a click on the map when it is in, notes how long the veil stays and what it says, and photographs what stands there and what does not yet (folder slow-pictures).
 * Somebody in a hurry is at the podiums 23 s after the door opens, by the page's own time: a page that draws in software walks as slowly as it draws (a frame counts for a tenth of a second at most), but a minute by the clock is the most it gets: on Medium it would need half an hour, and the line does not wait for it. What is not there then is named, and the visitor goes in and stands before it: does the page say that a work is still coming, or does it stand there by then, and after how many seconds is all of it there?
 * It ends with an error when a file was asked for at the site as well though the store lives, or when nothing came for a minute before the door was open.
 */
import { execSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pp from 'puppeteer-core'

const [at, tier = 'low', megabits = '3', minutes = '12', name = 'new'] = process.argv.slice(2), here = new URL(at), sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim(), wait = (ms) => new Promise((k) => setTimeout(k, ms))
// a room of its own for this program and its browser, whose only way out is a pair of cables of which the far end is slow
if (!process.env.ON_THE_LINE) {
  const out = sh("ip route show default | awk '{print $5; exit}'")
  for (const c of ['ip netns add slow', 'ip link add far0 type veth peer name near0', 'ip link set near0 netns slow', 'ip addr add 10.77.0.1/24 dev far0', 'ip link set far0 up', 'ip netns exec slow ip addr add 10.77.0.2/24 dev near0', 'ip netns exec slow ip link set near0 up', 'ip netns exec slow ip link set lo up', 'ip netns exec slow ip route add default via 10.77.0.1',
    'sysctl -qw net.ipv4.ip_forward=1', `iptables -t nat -A POSTROUTING -s 10.77.0.0/24 -o ${out} -j MASQUERADE`, 'iptables -I FORWARD -s 10.77.0.0/24 -j ACCEPT', 'iptables -I FORWARD -d 10.77.0.0/24 -j ACCEPT', 'mkdir -p /etc/netns/slow', "sh -c 'echo nameserver 8.8.8.8 > /etc/netns/slow/resolv.conf'",
    // the packets are cut to size before the line, or a whole parcel of them passes as one
    'ethtool -K far0 tso off gso off gro off', `tc qdisc add dev far0 root handle 1: tbf rate ${megabits}mbit burst 16kb latency 400ms`, 'tc qdisc add dev far0 parent 1:1 handle 10: netem delay 40ms limit 200']) sh(`sudo ${c}`)
  // a build served on this machine is localhost to the browser too: only there does it have a service worker without a certificate
  if (here.hostname === 'localhost') sh(`sudo ip netns exec slow sh -c 'socat TCP-LISTEN:${here.port},fork,reuseaddr TCP:10.77.0.1:${here.port} >/dev/null 2>&1 &'`)
  const r = spawnSync('sudo', ['ip', 'netns', 'exec', 'slow', 'sudo', '-u', os.userInfo().username, 'env', 'ON_THE_LINE=1', `CHROME_PATH=${process.env.CHROME_PATH ?? ''}`, `HOME=${os.homedir()}`, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' })
  process.exit(r.status ?? 1)
}
const b = await pp.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'clay-')), protocolTimeout: 900000, defaultViewport: { width: 1100, height: 620 }, args: ['--no-sandbox', '--mute-audio', /* its own downloads would share the line */ '--disable-component-update', '--disable-features=OptimizationGuideModelDownloading,OptimizationHints,OnDeviceModel',  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage(), said = [], came = () => Number(fs.readFileSync('/sys/class/net/near0/statistics/rx_bytes', 'utf8')), began = came(), t0 = Date.now()
p.on('console', (m) => ['warn', 'warning', 'error'].includes(m.type()) && said.push(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${m.text().slice(0, 180)}`)); p.on('pageerror', (e) => said.push(e.message.slice(0, 200)))
/** What the page itself asked for, large files only: path on the site -> [store, site] times. What a kept copy answers comes without a byte over the line, but it does count here as asked: the loader asks for what was fetched ahead. */
const asked = new Map(), big = /\.(glb|webp|webm|mp4)$/, lost = []
p.on('request', (r) => { if (r.method() !== 'GET' || !/^https?:/.test(r.url())) return; const u = new URL(r.url()), far = /^\/clay\/assets\/[0-9a-f]{12}(\/.+)$/.exec(u.pathname), k = far ? far[1] : u.pathname; if (!big.test(k)) return; const n = asked.get(k) ?? [0, 0]; n[far ? 0 : 1]++; asked.set(k, n) })
p.on('requestfailed', (r) => { if (r.method() === 'GET' && big.test(new URL(r.url()).pathname)) lost.push(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${new URL(r.url()).pathname.slice(-60)} ${r.failure()?.errorText}`) })
await p.evaluateOnNewDocument(() => {
  const w = (window.__walk = { own: 0, began: 0, at: 0, missing: null }), short = (l) => l.map((u) => u.split('/').pop())
  let was = 0
  const beat = (t) => {
    const on = /^(ready|entered)/.test(window.__museum?.store.getState().phase ?? '')
    if (on) { w.began ||= t; w.own += Math.min(0.1, (t - (was || t)) / 1000) }
    was = t
    if (w.began && (w.own >= 23 || t - w.began > 60000) && !w.missing && window.__missing) { w.at = Math.round((t - w.began) / 1000); w.missing = short(window.__missing(11.6, 4.6)) }
    if (!w.missing) requestAnimationFrame(beat)
  }
  requestAnimationFrame(beat)
})
// Chrome counts the cable it has just been given as a change of network and drops what it was asking for
await wait(5000)
// what is under way of the large files, by the page's own requests
const way = new Set()
p.on('request', (r) => { if (r.method() === 'GET' && /^https?:/.test(r.url()) && /\/clay\/assets\//.test(r.url())) way.add(r) })
for (const e of ['requestfinished', 'requestfailed']) p.on(e, (r) => way.delete(r))
const press = name === 'press', shots = []
/** The works of the room at the podiums, and the seconds after arriving there until the first of them stands, the six small ones, and all. */
const GALLERY = ['silent-sentinel', 'harvest-guardian', 'the-basket-weaver', 'festival-dancers', 'bankura-horse', 'bankura-horse-life-size', 'horse-figurine']
let veil = null, pressed = 0, inside = 0, most = 0, line = null, first = null, small = null, all = null
const seconds = () => Math.round((Date.now() - t0) / 1000)
/** Presses once and never again: the visitor goes in by themselves, or this visit fails. */
const hurry = async () => {
  fs.mkdirSync('slow-pictures', { recursive: true })
  while (!pressed) { await wait(1000); if (await p.evaluate(() => { const b = document.querySelector('.ui-entry__skip'); if (!b?.checkVisibility({ visibilityProperty: true })) return false; b.click(); return true }).catch(() => false)) pressed = seconds() }
  while (!inside) { await wait(1000); if (await p.evaluate(() => window.__museum?.store.getState().phase === 'entered').catch(() => false)) inside = seconds() }
  await wait(4000)
  await p.screenshot({ path: `slow-pictures/${tier}-first.jpg`, quality: 80 }).catch(() => {})
  // by the map, as a visitor goes: only so there is a veil
  const byMap = await p.evaluate(() => {
    const m = window.__museum
    if (!m.store.getState().mapOpen) m.store.getState().setMapOpen(true)
    return new Promise((k) => setTimeout(() => {
      const room = [...document.querySelectorAll('.ui-map__svg [role="button"]')].find((e) => /Gallery A/.test(e.getAttribute('aria-label') ?? '')), t = performance.now(), v = (window.__veil = { room: !!room, down: false, lifted: null, said: [] })
      // told by the page itself: between two pictures of a page that draws in software a whole veil can pass
      const look = () => { const on = document.querySelector('.ui-fade.is-on'), n = on?.querySelector('p')?.textContent, s = +((performance.now() - t) / 1000).toFixed(1); if (n && v.said.at(-1)?.[1] !== n) v.said.push([s, n]); if (on) v.down = true; else if (v.down) v.lifted ??= s }
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] })
      // chosen with the keyboard: one arrives at the room's own place
      room?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); k(!!room)
    }, 500))
  })
  if (!byMap) await p.evaluate(() => window.__museum.teleport(11.6, 6.6, 0, 0))
  const there = Date.now()
  void (async () => {
    while (all === null && Date.now() - there < 170000) {
      const not = await p.evaluate(() => window.__missing(11.6, 6.6).map((u) => u.split('/').pop().replace('.glb', ''))).catch(() => null), s = Math.round((Date.now() - there) / 1000)
      if (not) { const left = GALLERY.filter((g) => not.includes(g)); if (left.length < GALLERY.length) first ??= s; if (left.every((g) => g === 'harvest-guardian')) small ??= s; if (!left.length) all = s }
      await wait(1000)
    }
  })()
  for (const [k, s] of [2, 15, 40, 90].entries()) {
    await wait((s - ([2, 15, 40, 90][k - 1] ?? 0)) * 1000)
    const now = await p.evaluate(() => ({ line: document.querySelector('.ui-coming')?.textContent ?? null, missing: window.__missing?.(11.6, 4.6).map((u) => u.split('/').pop()) ?? null })).catch(() => null)
    line ||= now?.line
    veil = await p.evaluate(() => window.__veil).catch(() => veil)
    shots.push({ s, ...now, under: way.size })
    if (s >= 15) most = Math.max(most, way.size)
    await p.screenshot({ path: `slow-pictures/${tier}-podiums-${s}.jpg`, quality: 80 }).catch(() => {})
  }
}
/** Goes in and stands at the podiums where something was missing: what the page says of the room's own works, and when all that was missing stands. */
let before2 = null
const standBefore = async () => {
  const from = Date.now(), s = () => Math.round((Date.now() - from) / 1000), r = { said: null, saidAfter: null, roomAfter: null, allAfter: null }
  await p.evaluate(() => { window.__museum.store.getState().setPhase('entered'); window.__museum.teleport(11.6, 6.6, 0, 0) }).catch(() => {})
  while (r.allAfter === null && s() < 180) {
    const now = await p.evaluate(() => ({ line: document.querySelector('.ui-coming')?.textContent || null, left: window.__missing(11.6, 4.6).map((u) => u.split('/').pop().replace('.glb', '')) })).catch(() => null)
    if (now) {
      if (now.line && !r.said) { r.said = now.line; r.saidAfter = s() }
      if (!now.left.some((g) => GALLERY.includes(g))) r.roomAfter ??= s()
      if (!now.left.length) r.allAfter = s()
    }
    await wait(1000)
  }
  return r
}
const come = () => p.goto(`${at}/gallery?noarrival&noanalytics&nolive&lang=en&quality=${tier}`, { waitUntil: 'domcontentloaded', timeout: 300000 })
await come().catch((e) => { if (!/NETWORK_CHANGED/.test(e.message)) throw e; return come() })
let looked = !press
const hurried = press ? hurry().catch((e) => said.push(`hurry: ${e.message}`)).finally(() => (looked = true)) : null
let enter = 0, before = began, still = 0, stood = 0, button = 0, made = 0, missing = null, podiums = null, walked = null, whole = 0, idle = 0
// on past the door, until nothing comes any more: only then is everything there that was meant to be downloaded ahead
for (let k = 0; (!whole || !looked || (name === 'new' && !podiums)) && Date.now() - t0 < Number(minutes) * 60000; k++) {
  await wait(10000)
  const look = await Promise.race([p.evaluate(() => { const g = window.__museum?.store.getState(); return { phase: g?.phase ?? 'none', made: !!g?.sceneCompiled, button: !!document.querySelector('.ui-entry__skip')?.checkVisibility({ visibilityProperty: true }), missing: window.__missing?.(0, 60).length ?? null, podiums: window.__walk?.missing ?? null, own: +(window.__walk?.own ?? 0).toFixed(1), at: window.__walk?.at } }).catch(() => null), wait(8000).then(() => null)]), now = came(), all = [...asked.values()], s = Math.round((Date.now() - t0) / 1000)
  // an idle line counts only when more came after it: at the end all is here, and a machine without a graphics card builds for a minute more
  if (!enter) { if (now - before < 20000) still++; else { stood = Math.max(stood, still); still = 0 } }
  if (look?.button) button ||= s; if (look?.made) made ||= s; if (!enter && /^(ready|entered)/.test(look?.phase)) {
    enter = s; missing = look.missing
    // from here on it is about files: a small picture lets a page without a graphics card walk at more than a crawl
    if (!press) await p.setViewport({ width: 320, height: 180 }).catch(() => {})
  }
  if (podiums === null && look?.podiums) {
    podiums = look.podiums; walked = look.at
    if (podiums.length && !press) before2 = await standBefore()
  }
  idle = enter && now - before < 60000 ? idle + 1 : 0; if (idle >= 3) whole ||= s - 30
  if (k % 3 === 0 || enter === s) console.log(`${String(s).padStart(4)} s  ${look?.phase ?? 'busy'}  ${look?.own ? `walked ${look.own} s of its own time, ` : ''}${((now - began) / 1e6).toFixed(1)} MB, ${(((now - before) * 8) / 1e7).toFixed(1)} Mbit/s; store ${all.reduce((n, a) => n + a[0], 0)}, site ${all.reduce((n, a) => n + a[1], 0)} files`)
  before = now
}
if (press) await Promise.race([hurried, wait(120000)])
const both = [...asked].filter(([, [f, s]]) => f && s).map(([k]) => k), MB = +((came() - began) / 1e6).toFixed(1)
console.log(JSON.stringify({ name, tier, megabits: +megabits, withoutWaiting: button || null, firstRoomMade: made || null, enter: enter || null, missingInFirstRoom: missing, podiumsReachedAfter: walked, missingAtPodiumsWhenReached: podiums, ...(before2 && { thenStandingThere: before2 }), allHere: whole || null, MB, files: asked.size, atBoth: both.length, twiceAtSite: [...asked.values()].filter(([, s]) => s > 1).length, lost: lost.length, stoodStillSeconds: stood * 10, ...(press && { pressed, inside, veil, firstWorkOfGalleryA: first, itsSmallOnes: small, allOfIt: all, atThePodiums: shots, mostUnderWay: most }) }))
for (const l of [...both.slice(0, 8).map((k) => `at both: ${k}`), ...lost.slice(0, 8), ...new Set(said)].slice(0, 30)) console.log('  ', l)
await Promise.race([b.close(), wait(5000)])
// without all four looks nothing has been measured; the veil's seconds are only told: a page that draws in software takes them for its pictures, not for the line
if (press) process.exit(both.length || !pressed || !inside || shots.length < 4 || first === null || small === null || all === null || most > 8 || !veil?.lifted || veil.said.some(([, n]) => Number(/\d+/.exec(n)?.[0]) > GALLERY.length) ? 1 : 0)
process.exit(name === 'new' && (both.length || stood >= 6 || !enter || missing || !podiums || (podiums.length && (before2.allAfter === null || (podiums.some((u) => GALLERY.includes(u.replace('.glb', ''))) && !before2.said && !(before2.roomAfter <= 10))))) ? 1 : 0)
