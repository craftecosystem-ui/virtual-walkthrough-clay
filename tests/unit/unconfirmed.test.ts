/** Clay's names of traditions that the workshop has not confirmed: silent for visitors, and marked one by one in `?review`. */
import assert from 'node:assert/strict'
import test from 'node:test'

const texts = async (search: string, turn: string) => {
  ;(globalThis as { window?: unknown }).window = { location: { search } }
  try {
    const { GRAND_CRAFTS_OBJECTS } = (await import(`../../src/museum/config/grandObjects/crafts.ts?${turn}`)) as typeof import('../../src/museum/config/grandObjects/crafts')
    return GRAND_CRAFTS_OBJECTS.filter((o) => o.id.startsWith('craft-')).map((o) => [o.description, o.i18n?.hi?.description, o.i18n?.bn?.description] as const)
  } finally {
    delete (globalThis as { window?: unknown }).window
  }
}
test('every name shown in curator review says that it is unconfirmed; a visitor sees none', async () => {
  const [seen, open] = [await texts('', 'visitor'), await texts('?review=', 'review')]
  assert.ok(open.length > 10 && seen.length === open.length)
  for (const [en, hi, bn] of open) {
    assert.match(en ?? '', /^Unconfirmed: /)
    assert.match(hi ?? '', /^अपुष्ट: /)
    assert.match(bn ?? '', /^অনিশ্চিত: /)
  }
  seen.forEach(([en], i) => {
    assert.doesNotMatch(en ?? '', /Unconfirmed/)
    assert.notEqual(en, open[i][0])
  })
})
