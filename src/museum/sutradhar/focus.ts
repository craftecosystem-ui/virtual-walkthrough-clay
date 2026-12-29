/**
 * The most important place of a picture, as the curators marked it: where it has to be cropped, that place stays in sight.
 * A picture is named by the last part of its address (`work:files/<name>`). With nothing marked, nothing is written into the
 * page and every crop is as it was made. The scene asks with what `held()` gives, a page of the server with its own rows.
 */
import type { CSSProperties } from 'react'
import type { Row } from './reach'
import { held, settingIn, type Spot } from './settings'

const fileOf = (url: string) => url.split(/[?#]/)[0].split('/').pop() ?? ''

/** From the left and from the top, 0 to 1; null: nobody has marked one. */
function spotOf(url: string | null | undefined, rows: readonly Row[]): Spot | null {
  const id = url && rows.length ? fileOf(url) : ''
  return id ? settingIn(rows, 'pictures', 'focus', { work: { type: 'files', id } }) : null
}
const percent = (n: number) => `${+(n * 100).toFixed(1)}%`

/** For `object-position`: "37% 20%". */
export function focusOf(url: string | null | undefined, rows: readonly Row[] = held()): string | undefined {
  const spot = spotOf(url, rows)
  return spot ? `${percent(spot[0])} ${percent(spot[1])}` : undefined
}
/** Spread on an <img> that is cropped; nothing at all when no place is marked. */
export function focused(url: string | null | undefined, rows?: readonly Row[]): { style?: CSSProperties } {
  const objectPosition = focusOf(url, rows)
  return objectPosition ? { style: { objectPosition } } : {}
}
/** For a crop that is drawn: which part of what is cut away lies to the left, and which above. Half of it, when no place is marked. */
export const cutAt = (url: string | null | undefined, rows: readonly Row[] = held()): Spot => spotOf(url, rows) ?? [0.5, 0.5]
