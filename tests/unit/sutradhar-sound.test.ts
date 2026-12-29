/** The curators' share of wind, water, rain, fire and wheel follows the visitor from room to room and from hour to hour, without anything being built anew. */
import assert from 'node:assert/strict'
import { afterEach, it, mock } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import * as esbuild from 'esbuild'
import type { CraftFrame } from '../../src/museum/media/soundscape/craft'
import type { OutdoorFrame } from '../../src/museum/media/soundscape/outdoor'

// the sounds bring hooks of React along, which the server's React of these tests does not have: as one file, as on the page
const from = ['config/objects', 'lighting/weather/weatherState', 'media/soundscape/craft', 'media/soundscape/outdoor', 'media/soundscape/synth', 'sutradhar/settings'] as const
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'museum-sound-')), 'sound.mjs')
await esbuild.build({
  stdin: { contents: from.map((m) => `export * from './src/museum/${m}'`).join('\n'), resolveDir: path.resolve(import.meta.dirname, '../..'), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'silent',
  // nothing is drawn here
  plugins: [{ name: 'no-canvas', setup: (b) => { b.onResolve({ filter: /^@react-three\/fiber$/ }, () => ({ path: 'fiber', namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const useFrame = () => {}' })) } }],
})
const { SCENE_OBJECTS, weatherNow, disposeCraft, updateCraft, updateOutdoor, noise, cleanRows, hold, stand } = (await import(pathToFileURL(file).href)) as Pick<typeof import('../../src/museum/config/objects'), 'SCENE_OBJECTS'> &
  Pick<typeof import('../../src/museum/lighting/weather/weatherState'), 'weatherNow'> &
  Pick<typeof import('../../src/museum/media/soundscape/craft'), 'disposeCraft' | 'updateCraft'> &
  Pick<typeof import('../../src/museum/media/soundscape/outdoor'), 'updateOutdoor'> &
  Pick<typeof import('../../src/museum/media/soundscape/synth'), 'noise'> &
  Pick<typeof import('../../src/museum/sutradhar/settings'), 'cleanRows' | 'hold' | 'stand'>

const row = (key: string, json: unknown, scope = 'museum') => ({ scope, key, json })
const set = (...rows: ReturnType<typeof row>[]) => {
  assert.equal(cleanRows(rows)?.length, rows.length, 'every row is one this museum takes')
  hold(rows)
}

/** As much of WebAudio as the soundscape uses: a level goes where it is sent at once. */
class Param {
  value = 0
  setTargetAtTime(v: number) { this.value = v }
  setValueAtTime(v: number) { this.value = v }
  linearRampToValueAtTime(v: number) { this.value = v }
  exponentialRampToValueAtTime(v: number) { this.value = v }
  cancelScheduledValues() {}
}
class Part {
  to: Part[] = []
  gain = new Param()
  frequency = new Param()
  detune = new Param()
  Q = new Param()
  offset = new Param()
  positionX = new Param()
  positionY = new Param()
  positionZ = new Param()
  buffer: unknown = null
  constructor(readonly kind: string) {}
  connect(n: Part) { this.to.push(n); return n }
  disconnect() { this.to.length = 0 }
  start() {}
  stop() {}
}
function sounds() {
  const parts: Part[] = []
  const make = (kind: string) => () => { const p = new Part(kind); parts.push(p); return p }
  const ctx = {
    sampleRate: 100,
    currentTime: 0,
    createGain: make('gain'), createBiquadFilter: make('filter'), createBufferSource: make('loop'), createOscillator: make('osc'), createPanner: make('panner'), createConstantSource: make('constant'),
    createBuffer: (_: number, length: number, rate: number) => ({ duration: length / rate, getChannelData: () => new Float32Array(length) }),
  }
  return { parts, ctx, out: new Part('out'), send: new Part('send') }
}
type Sounds = ReturnType<typeof sounds>
const frame = (s: Sounds, now = 0) => ({ ctx: s.ctx, out: s.out, send: s.send, now, horizon: now + 0.2, active: true, zone: 'inner', x: 0, z: 0, speed: 0, perched: false }) as unknown as CraftFrame
/** The level behind the panner that stands at this height over this spot. */
function level(s: Sounds, x: number, y: number, z: number) {
  const found = s.parts.filter((p) => p.kind === 'panner' && p.to.length && p.positionX.value === x && p.positionY.value === y && p.positionZ.value === z)
  assert.equal(found.length, 1, `one source at ${x}, ${y}, ${z}`)
  return found[0].to[0].gain
}
const at = (kind: string) => SCENE_OBJECTS.find((o) => o.kind === kind)!.position
const [ring, pit] = [at('water-ring'), at('pit-firing')]
const heard = (s: Sounds) => {
  const panners = s.parts.filter((p) => p.kind === 'panner').map((p) => p.to[0])
  const beside = (to: Part) => s.parts.filter((p) => p.kind === 'gain' && p.to.includes(to) && !panners.includes(p)).map((p) => p.gain.value)
  return { wind: level(s, 0, 5.6, 0).value, water: level(s, ring[0], 0.4, ring[2]).value, echo: beside(s.send), rain: level(s, 0, 4, 0).value, open: beside(s.out) }
}

// captions take themselves away after a while; nobody waits for that here
mock.timers.enable({ apis: ['setTimeout'] })
afterEach(() => {
  disposeCraft()
  hold(undefined)
  weatherNow.rain = 0
})

it('sounds as it was made when nothing is set, in every room and at every hour', () => {
  const s = sounds()
  weatherNow.rain = 1
  for (const [i, [room, hour]] of ([['inner', 'midday'], ['ring-a', 'night'], ['inner', 'dusk']] as const).entries()) {
    stand({ room, hour })
    updateCraft(frame(s, i))
    assert.deepEqual(heard(s), { wind: 1, water: 1, echo: [0.5], rain: 1, open: [1] }, `${room}, ${hour}`)
  }
})

it('goes to the share of another room or hour while it sounds', () => {
  const s = sounds()
  weatherNow.rain = 1
  stand({ room: 'inner', hour: 'midday' })
  set(row('sound.wind', 0.5, 'room:ring-a'), row('sound.wind', 1.5, 'room:ring-a;hour:night'), row('sound.water', 0.4, 'museum;hour:night'), row('sound.rain', 2, 'museum;hour:night'))
  updateCraft(frame(s))
  const made = { wind: 1, water: 1, echo: [0.5], rain: 1, open: [1] }, built = s.parts.filter((p) => p.kind === 'panner').length
  assert.deepEqual(heard(s), made)
  stand({ room: 'ring-a' })
  updateCraft(frame(s, 1))
  assert.deepEqual(heard(s), { ...made, wind: 0.5 })
  stand({ hour: 'night' })
  updateCraft(frame(s, 2))
  assert.deepEqual(heard(s), { wind: 1.5, water: 0.4, echo: [0.2], rain: 2, open: [2] })
  stand({ room: 'inner', hour: 'midday' })
  updateCraft(frame(s, 3))
  assert.deepEqual(heard(s), made)
  assert.equal(s.parts.filter((p) => p.kind === 'panner').length, built, 'nothing was built anew')
  // silent at one hour: it fades, and comes back at the next
  set(row('sound.rain', 0, 'museum;hour:night'))
  stand({ hour: 'night' })
  updateCraft(frame(s, 4))
  assert.deepEqual([heard(s).rain, heard(s).open], [0, [0]])
  stand({ hour: 'midday' })
  updateCraft(frame(s, 5))
  assert.deepEqual(heard(s), made)
})

it('burns lower at another hour, beside the pit', () => {
  const s = sounds()
  const by = (now: number) => ({ ...frame(s, now), zone: 'entrance-court', x: pit[0], z: pit[2] }) as CraftFrame
  const fire = () => level(s, pit[0], 0.4, pit[2]).value
  stand({ room: 'entrance-court', hour: 'midday' })
  updateCraft(by(0))
  assert.equal(fire(), 1)
  set(row('sound.work', 0.25, 'museum;hour:night'))
  updateCraft(by(1))
  assert.equal(fire(), 1)
  stand({ hour: 'night' })
  updateCraft(by(2))
  assert.equal(fire(), 0.25)
})

it('lets the breeze outside follow the room, too', () => {
  const s = sounds()
  const tick = (now: number) => updateOutdoor({ ...frame(s, now), zone: 'entrance-court', tod: 'midday', noise: noise(s.ctx as unknown as AudioContext) } as unknown as OutdoorFrame)
  stand({ room: 'entrance-court', hour: 'midday' })
  tick(100)
  // the one loop: through two filters and the level it was made with, then the curators' share
  const breezes = () => s.parts.filter((p) => p.kind === 'loop' && p.buffer === noise(s.ctx as unknown as AudioContext).pink)
  const loops = breezes()
  assert.equal(loops.length, 1)
  const own = loops[0].to[0].to[0].to[0], share = own.to[0]
  assert.deepEqual([own.gain.value, share.gain.value], [0.035, 1])
  set(row('sound.wind', 0.3, 'room:parikrama-west'), row('sound.wind', 0, 'room:parikrama-east'))
  for (const [i, [room, wants]] of ([['parikrama-west', 0.3], ['parikrama-east', 0], ['entrance-court', 1]] as const).entries()) {
    stand({ room })
    tick(100 + (i + 1) / 10)
    assert.deepEqual([own.gain.value, share.gain.value], [0.035, wants], room)
  }
  assert.equal(breezes().length, 1)
})
