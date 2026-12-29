/** Old sentences about what is still awaited give way in the saved content; a text of a curator stays. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { BUNDLED_TOUR_STOPS } from '../../src/museum/config/tour'
import { applyContent, bundledContent } from '../../src/museum/content/content'
import { TOUR_OVERRIDE } from '../../src/museum/content/exhibition'
import { giveWay } from '../../src/museum/content/giveWay'
import { OLD_TEXTS } from '../../src/museum/content/oldTexts'

const code = bundledContent()
const old = (start: string) => [...OLD_TEXTS].find((t) => t.startsWith(start))!
const [MAP, JARS, CABINET, POTS, PLAQUES, TOUR] = ['The map', 'Glass jars', 'A cabinet', 'Water pots', 'Painted clay', 'Pieces made'].map(old)
const object = (id: string) => code.objects.find((o) => o.id === id)!
const one = (o: object) => giveWay({ objects: [o] }, code).objects[0] as Record<string, unknown>

test('the list holds six sentences, and none of them stands in the code', () => {
  assert.equal(OLD_TEXTS.size, 6)
  const said = JSON.stringify([code, BUNDLED_TOUR_STOPS])
  for (const t of OLD_TEXTS) assert.ok(!said.includes(JSON.stringify(t)), t)
  assert.doesNotMatch(said, /once the workshop|as the workshop/)
})

test('an old sentence gives way to the text of the code for that very piece', () => {
  for (const [id, was, now] of [
    ['atlas-map', MAP, 'A relief map of India.'],
    ['library-soils', JARS, 'Glass jars for soil and clay samples, lit from behind.'],
    ['library-archive', CABINET, 'A cabinet of shallow drawers for sherds and samples. Each drawer is lit from inside when it is opened.'],
    ['haat-plaque-1', PLAQUES, 'Painted clay plaques made by potters of these traditions.'],
  ]) {
    assert.ok(object(id), id)
    assert.equal(one({ ...object(id), description: was }).description, now)
  }
  const pots = code.objects.filter((o) => o.description === 'Water pots, cups, lamps and bowls made by potters of these traditions.')
  assert.ok(pots.length > 3)
  for (const o of pots) assert.equal(one({ ...o, description: POTS }).description, o.description)
})

/** Word for word what the live content held on 29 December 2026: fifteen pieces, as they were saved on 1 November. */
const SAVED: [ids: string[], text: string][] = [
  [['atlas-map'], 'The map of India, with the places where the traditions in this pavilion are made. The places are marked once the workshop confirms them.'],
  [['haat-curved-shelf', 'haat-side-shelf-1', 'haat-side-shelf-2', ...[1, 2, 3, 4, 5, 6].map((n) => `haat-table-pot-${n}`)], 'Water pots, cups, lamps and bowls made by potters of these traditions. Each piece’s maker, village and price are given once the workshop confirms them.'],
  [['haat-plaque-1', 'haat-plaque-2', 'haat-plaque-3'], 'Painted clay plaques made by potters of these traditions. Each piece’s maker, village and price are given once the workshop confirms them.'],
  [['library-archive'], 'A cabinet of shallow drawers for sherds and samples. Each drawer is lit from inside when it is opened. Its contents are added as the workshop catalogues them.'],
  [['library-soils'], 'Glass jars for soil and clay samples, lit from behind. The samples and their places are added as the workshop collects them.'],
]
test('the fifteen sentences that were saved live all give way', () => {
  assert.equal(SAVED.flatMap(([ids]) => ids).length, 15)
  for (const [ids, text] of SAVED) {
    assert.ok(OLD_TEXTS.has(text), text)
    for (const id of ids) {
      assert.ok(object(id)?.description, id)
      assert.equal(one({ ...object(id), description: text }).description, object(id).description, id)
    }
  }
})

test('a text of a curator stays, and so does one that only contains an old sentence', () => {
  for (const mine of ['Our map.', `${MAP} Ask at the desk.`, ` ${MAP}`, MAP.toLowerCase(), '']) assert.equal(one({ ...object('atlas-map'), description: mine }).description, mine)
  const seen = one({ ...object('atlas-map'), title: 'Our Map', height: 4, description: MAP })
  assert.deepEqual([seen.title, seen.height, seen.description], ['Our Map', 4, 'A relief map of India.'])
})

test('a saved translation of an old sentence goes with it, other translations stay', () => {
  const i18n = { hi: { title: 'मेरा नक़्शा', description: 'पुराना' }, ta: { description: 'பழையது' } }
  const seen = one({ ...object('atlas-map'), description: MAP, i18n }).i18n as Record<string, Record<string, string>>
  assert.deepEqual(seen.hi, { title: 'मेरा नक़्शा', description: object('atlas-map').i18n!.hi!.description })
  assert.deepEqual(seen.ta, {})
  assert.deepEqual(one({ ...object('atlas-map'), description: 'Our map.', i18n }).i18n, i18n)
})

test('visitors read the code’s text, a page opened to see what is saved shows the saved one', () => {
  const saved = { objects: code.objects.map((o) => (o.id === 'atlas-map' ? { ...o, description: MAP } : o)) }
  const seen = () => SCENE_OBJECTS.find((o) => o.id === 'atlas-map')!.description
  applyContent(saved)
  assert.equal(seen(), 'A relief map of India.')
  applyContent(saved, true)
  assert.equal(seen(), MAP)
  applyContent(saved)
  assert.equal(seen(), 'A relief map of India.')
})

test('a saved tour loses the old sentence too, and keeps every other stop as it was saved', async () => {
  const stops = BUNDLED_TOUR_STOPS.map((s) => (s.id === 'haat' ? { ...s, text: TOUR } : s.id === 'sphere-well' ? { ...s, text: 'Ours.' } : { ...s }))
  const walk = async (asSaved: boolean) => {
    applyContent({ objects: code.objects, tour: stops } as Parameters<typeof applyContent>[0], asSaved)
    assert.equal(TOUR_OVERRIDE.stops?.length, stops.length)
    const { TOUR_STOPS } = (await import(`../../src/museum/config/tour.ts?${asSaved}`)) as typeof import('../../src/museum/config/tour')
    return ['haat', 'sphere-well'].map((id) => TOUR_STOPS.find((s) => s.id === id)!.text)
  }
  try {
    assert.deepEqual(await walk(false), ['Pieces made by potters of these traditions, under clay lanterns.', 'Ours.'])
    assert.deepEqual(await walk(true), [TOUR, 'Ours.'])
  } finally {
    TOUR_OVERRIDE.stops = null
    TOUR_OVERRIDE.asSaved = false
  }
})
