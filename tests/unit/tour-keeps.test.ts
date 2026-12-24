/** Saving the pavilion's own tour loses nothing of it: chapters, cues and perches stay (validateTour is what a save stores). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { TOUR_CHAPTERS, TOUR_PERCHES, validateTour } from '../../src/server/handlers/content'
import { BUNDLED_TOUR_STOPS } from '../../src/museum/config/tour'
import { PERCH_IDS } from '../../src/museum/navigation/perch'

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const stops = () => plain(BUNDLED_TOUR_STOPS) as unknown as Record<string, unknown>[]

it('stores every stop of the own tour as it is, and again the same', () => {
  const saved = plain(validateTour(stops()))
  assert.deepEqual(saved, stops())
  assert.deepEqual(plain(validateTour(saved)), saved)
  for (const k of ['chapter', 'cue', 'perch']) assert.ok(saved.some((s) => s[k]), k)
})
it('knows the chapters and perches of the museum', () => {
  assert.deepEqual([...TOUR_PERCHES], [...PERCH_IDS])
  assert.deepEqual([...new Set(BUNDLED_TOUR_STOPS.map((s) => s.chapter))].sort(), [...TOUR_CHAPTERS].sort())
})
it('refuses what is none, by the name of its field, and drops what it does not know', () => {
  for (const [k, v] of [['chapter', 'dust'], ['cue', 'loud'], ['cue', { fx: 'one' }], ['cue', { music: 3 }], ['perch', { id: 'moon', t: 0 }], ['perch', { id: 'duplex', t: 2 }]] as const) {
    assert.throws(() => validateTour([{ ...stops()[0], [k]: v }]), (e: { status?: number; body?: { field?: string } }) => e.status === 400 && e.body?.field === `stops[0].${k}`, `${k} ${JSON.stringify(v)}`)
  }
  assert.deepEqual(validateTour([{ ...stops()[0], cue: { music: 'air', volume: 9 }, junk: 1 }])[0].cue, { music: 'air' })
})
