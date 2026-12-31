/** The large files are asked for in our own store first and come from the site where that does not answer (src/museum/utils/far.ts, again.ts, public/sw.js); the script that sends them can only add (scripts/deploy/files.mjs). */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
// @ts-expect-error a plain script, without types
import { askew, listed, read, refused } from '../../scripts/deploy/files.mjs'
import { FAR_FILES } from '../../src/museum/config/farFiles.generated'
import { modelFiles } from '../../src/museum/models/modelDownload'
import { askAgain } from '../../src/museum/utils/again'
import { Far } from '../../src/museum/utils/far'

const HERE = 'https://museum.example.org', AT = 'https://store.example.org/clay/assets', hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)
const POT = '/models/a/pot.glb', JAR = '/models/a/jar.glb', FILES = { [POT]: hash('pot'), [JAR]: hash('jar') }, FAR_POT = `${AT}/${hash('pot')}${POT}`
type Answer = () => Response | Promise<Response>
const good: Answer = () => new Response('pot'), gone: Answer = () => Promise.reject(new TypeError('Failed to fetch')), mute: Answer = () => new Promise(() => {}), says = (status: number): Answer => () => new Response('no', { status })
const body = (end: (c: ReadableStreamDefaultController<Uint8Array>) => void, headers = {}): Answer => () => new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(3)); end(c) } }), { headers })
const broken = body((c) => setTimeout(() => c.error(new TypeError('network error')), 2)), stuck = body(() => {}), short = body((c) => c.close(), { 'content-length': '9' })
/** The loaders of three.js as the museum has them, on a net where the store answers as told and the site always has the file. */
async function loads(store: Answer, urls: string[], far: Far) {
  const was = globalThis.fetch, asked: string[] = [], counts = { begun: 0, ended: 0, least: 1 }, made = new Map<string, Blob>(), url = { make: URL.createObjectURL, drop: URL.revokeObjectURL }
  globalThis.fetch = (async (u: string, how?: RequestInit) => { if (how?.method !== 'HEAD') asked.push('store'); assert.ok(u.startsWith(AT)); return store() }) as unknown as typeof fetch
  URL.createObjectURL = (b) => { const k = `blob:${made.size}`; made.set(k, b as Blob); return k }
  URL.revokeObjectURL = (k) => { made.delete(k) }
  const manager = { itemStart: () => { counts.begun++ }, itemEnd: () => { counts.ended++; counts.least = Math.min(counts.least, counts.begun - counts.ended) } }
  class Kind {
    manager = manager
    load(u: string, ok: (d: unknown) => void) {
      manager.itemStart(); const kept = made.get(u); if (!kept) asked.push('site')
      void (async () => { ok(kept ? `store:${await kept.text()}` : 'site'); manager.itemEnd() })()
    }
  }
  askAgain(Kind, [1, 1, 1], far)
  const out: unknown[] = []
  try { for (const u of urls) out.push(await new Promise((ok) => new Kind().load(u, ok))); await new Promise((k) => setTimeout(k, 5)) } finally { globalThis.fetch = was; URL.createObjectURL = url.make; URL.revokeObjectURL = url.drop }
  assert.equal(counts.begun, counts.ended, 'the loading screen waits for as many as come'); assert.equal(made.size, 0, 'nothing stays in memory')
  return { out, asked }
}
const at = (now = () => 0) => new Far(AT, FILES, now, 2)

test('only the files on the list have an address in the store, and none where the build knows of no store', () => {
  assert.equal(at().of(POT), FAR_POT)
  for (const u of ['/models/a/other.glb', '/api/content', 'https://elsewhere.example/a.glb', 'blob:x', 'toString', '/media/models/x.glb']) assert.equal(at().of(u), null, u)
  assert.equal(new Far('', FILES).of(POT), null)
})
test('while the store answers the site is not asked', async () => assert.deepEqual(await loads(good, [POT, JAR], at()), { out: ['store:pot', 'store:pot'], asked: ['store', 'store'] }))
test('a file that is not there comes from the site, and the next is asked for in the store again', async () => {
  for (const s of [403, 404]) assert.deepEqual(await loads(says(s), [POT, JAR], at()), { out: ['site', 'site'], asked: ['store', 'site', 'store', 'site'] })
})
test('a store that is gone, refuses or says nothing, not even to a small question, is left alone for five minutes', async () => {
  for (const bad of [gone, says(503), mute]) {
    let now = 0
    const far = at(() => now)
    assert.deepEqual(await loads(bad, [POT, JAR], far), { out: ['site', 'site'], asked: ['store', 'site', 'site'] })
    now = 299999; assert.equal(far.of(POT), null); now = 300001; assert.ok(far.of(POT))
  }
})
test('a download that is lost while the store lives is asked for there once more, then at the site; a store that only ever breaks off is given up', async () => {
  for (const bad of [broken, short, stuck]) {
    const far = at()
    assert.deepEqual(await loads(bad, [POT], far), { out: ['site'], asked: ['store', 'store', 'site'] }); assert.ok(far.of(JAR))
    await loads(bad, [JAR, POT, JAR], far); assert.equal(far.of(POT), null)
  }
})
/** Files of a store on a line that is held back: `piece` ms between two pieces of any file at all, dealt out as they were asked for. */
const LIST = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`/models/a/${i}.glb`, hash(`${i}`)]))
async function onLine<T>(piece: number, pieces: number, go: (far: Far, asked: string[], most: () => number) => Promise<T>) {
  const was = globalThis.fetch, asked: string[] = [], line: (() => void)[] = []; let open = 0, most = 0
  const bell = setInterval(() => line.shift()?.(), piece)
  globalThis.fetch = (async (u: string, how?: RequestInit) => {
    if (how?.method === 'HEAD') return new Response(null)
    asked.push(u); most = Math.max(most, ++open)
    // the headers are here at once, the bytes when their turn comes
    return new Response(new ReadableStream<Uint8Array>({ async start(c) { for (let i = 0; i < pieces; i++) { await new Promise<void>((k) => line.push(k)); c.enqueue(new Uint8Array(1)) } open--; c.close() } }))
  }) as unknown as typeof fetch
  try { return await go(new Far(AT, LIST, () => 0, 2), asked, () => most) } finally { clearInterval(bell); globalThis.fetch = was }
}
test('on a slow line 45 files wanted at once are each asked for once, a few at a time, and the store is not called dead between two pieces', async () => {
  // 70 ms between two pieces, nearly twice the silence after which the store is asked whether it lives
  await onLine(70, 1, async (far, asked, most) => {
    const n = await Promise.all(Object.keys(LIST).map((f) => far.read(far.of(f)!, () => {})))
    assert.deepEqual(n, n.map(() => 1)); assert.equal(asked.length, 45); assert.equal(new Set(asked).size, 45); assert.ok(most() <= 6, `${most()}`); assert.ok(far.of('/models/a/0.glb'))
  })
})
test('a file that has not a byte of its own for minutes is not taken for lost while the store sends others', async () => {
  const was = globalThis.fetch, far = at(), asked: string[] = []
  // the jar stands still far longer than the minute that counts (480 ms here), and the pot comes all the while
  globalThis.fetch = (async (u: string, how?: RequestInit) => {
    if (how?.method === 'HEAD') return new Response(null)
    asked.push(u); const jar = u.endsWith(JAR)
    return new Response(new ReadableStream<Uint8Array>({ async start(c) { for (let i = 0; i < (jar ? 1 : 80); i++) { await new Promise((k) => setTimeout(k, jar ? 900 : 10)); c.enqueue(new Uint8Array(1)) } c.close() } }))
  }) as unknown as typeof fetch
  try { assert.deepEqual(await Promise.all([far.read(far.of(JAR)!, () => {}), far.read(far.of(POT)!, () => {})]), [1, 80]); assert.equal(asked.length, 2) } finally { globalThis.fetch = was }
})
test('while the museum is made ready more files are under way, and afterwards no more than six again', async () => {
  await onLine(3, 2, async (far, asked, most) => {
    far.limit = 20
    const all = Object.keys(LIST).map((f) => far.read(far.of(f)!, () => {})); await new Promise((k) => setTimeout(k, 20)); assert.equal(most(), 20)
    far.limit = 6; await Promise.all(all); assert.equal(asked.length, 45); assert.equal(most(), 20)
    const more = far.blob(far.of('/models/a/1.glb')!); assert.equal((await more).size, 2)
  })
})
test('what the scene waits for goes before what is fetched ahead, and a file under way is not asked for beside it', async () => {
  await onLine(3, 1, async (far, asked) => {
    const ahead = Object.keys(LIST).slice(0, 20).map((f) => far.read(far.of(f)!, () => {})), blob = far.blob(far.of('/models/a/40.glb')!), twice = far.read(far.of('/models/a/2.glb')!, () => {})
    assert.equal((await blob).size, 1); await Promise.all([...ahead, twice])
    assert.ok(asked.findIndex((u) => u.endsWith('/40.glb')) <= 6); assert.equal(asked.filter((u) => u.endsWith('/2.glb')).length, 1)
  })
})

/** The service worker on a device that has kept something already. */
function worker(userAgent: string, kept: Record<string, string> = {}, answer = 'pot') {
  const heard: Record<string, (e: unknown) => void> = {}, store = new Map(Object.entries(kept).map(([k, v]) => [HERE + k, new Response(v, { headers: { date: new Date().toUTCString() } })])), asked: string[] = [], name = (k: string | { url: string }) => (typeof k === 'string' ? k : k.url)
  const c = { match: async (k: string) => store.get(name(k))?.clone(), keys: async () => [...store.keys()].map((url) => ({ url })), delete: async (k: string) => store.delete(name(k)), put: async (k: string, a: Response) => { store.set(name(k), new Response(await a.arrayBuffer(), { headers: a.headers })) } }
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self: { navigator: { userAgent }, crypto, addEventListener: (k: string, f: (e: unknown) => void) => { heard[k] = f }, location: { origin: HERE } }, URL, Response, Uint8Array, Array, caches: { open: async () => c }, fetch: async (r: { url: string }) => { asked.push(r.url); return new Response(answer) } })
  const ask = async (url: string) => {
    let a: Promise<Response> | null = null
    heard.fetch({ request: { method: 'GET', url, mode: 'cors', destination: '', headers: new Headers() }, respondWith: (p: Promise<Response>) => { a = p }, waitUntil() {} })
    const r = await (a as Promise<Response> | null), text = await r?.text(); await new Promise((ok) => setTimeout(ok, 5)); return text
  }
  return { ask, asked, store }
}
test('a file is kept once, from wherever it came, and what an earlier visit has is not fetched again', async () => {
  const w = worker('Chrome/143'); assert.equal(await w.ask(FAR_POT), 'pot'); assert.equal(await w.ask(FAR_POT), 'pot'); assert.equal(await w.ask(HERE + POT), 'pot'); assert.deepEqual(w.asked, [FAR_POT]); assert.deepEqual([...w.store.keys()], [HERE + POT])
  const old = worker('Chrome/143', { [POT]: 'pot' }); assert.equal(await old.ask(FAR_POT), 'pot'); assert.equal(await old.ask(FAR_POT), 'pot'); assert.deepEqual(old.asked, [])
})
test('an older file under the same name is not taken for the new one', async () => {
  const w = worker('Chrome/143', { [POT]: 'an older pot' }); assert.equal(await w.ask(FAR_POT), 'pot'); assert.deepEqual(w.asked, [FAR_POT]); assert.equal(await w.store.get(HERE + POT)?.text(), 'pot')
})
test('in Safari the browser keeps the large files itself, and other addresses are nobody’s business', async () => {
  assert.equal(await worker('AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15').ask(FAR_POT), undefined); assert.equal(await worker('Chrome/143').ask('https://elsewhere.example/a.glb'), undefined); assert.equal(await worker('Chrome/143').ask(`${FAR_POT}?again=1`), undefined)
})

test('the list is that of the files in public (else: node scripts/deploy/files.mjs list)', () => {
  assert.equal(fs.readFileSync('src/museum/config/farFiles.generated.ts', 'utf8').replaceAll('\r', ''), listed(read()))
  for (const f of modelFiles('medium', { x: 0, z: 0 })) assert.ok(FAR_FILES[f.url], f.url)
})
test('the script can only add, and only in the pavilion’s own folder', () => {
  const to = 's3://b/clay/assets/', ok = ['--no-overwrite']
  assert.equal(refused(['cp', 'd', to, ...ok]), ''); assert.equal(refused(['cp', 'f', `${to}0123456789ab/models/a.glb`, ...ok]), '')
  for (const a of [['rm', to], ['mv', 'd', to, ...ok], ['sync', 'd', to, '--delete'], ['cp', 's3://b/x', to, ...ok], ['cp', 'd', to], ['cp', 'd', 's3://b/', ...ok], ['cp', 'd', 's3://b/stone/assets/', ...ok], ['cp', 'd', 's3://b/clay/', ...ok], ['cp', 'd', `${to}0123456789ab/../../x`, ...ok]]) assert.ok(refused(a), a.join(' '))
})
test('what a visitor could not read, or not keep, is found', () => {
  const head = { 'content-type': 'model/gltf-binary', 'content-length': '3', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=31536000, immutable' }
  assert.deepEqual(askew('/a.glb', new Response('pot', { headers: head }), 3), [])
  for (const [k, v] of Object.entries({ 'content-type': 'text/html', 'content-length': '2', 'access-control-allow-origin': 'https://a.b', 'cache-control': 'no-store', 'content-encoding': 'br' })) assert.equal(askew('/a.glb', new Response('pot', { headers: { ...head, [k]: v } }), 3).length, 1, k)
  assert.match(askew('/a.glb', new Response('', { status: 403 }), 3)[0], /403/)
})
