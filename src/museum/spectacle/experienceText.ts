/**
 * EXPERIENCE TEXT — the visitor-facing words of the experience moments (SPECTACLE F1, F4,
 * F30–F34, GRAND §8 P5): the Clay Passport, the perches, Frames of Clay, Moments, "Inside the
 * clay" and the docent's moments.
 *
 * The words themselves stand in i18n/en.ts with all the others (`xp.*`); this is the short way to them.
 *
 *   const x = useXT(); x('xp.stamped', { name })      // React, follows the language
 *   xt('xp.on.duplex')                                 // anywhere (current language)
 */
import { getLang, translate, useLang, wordsOf, type Lang, type Vars } from '../i18n'
import { en, type DictKey } from '../i18n/en'

export type XKey = Extract<DictKey, `xp.${string}` | 'caption.stamp'>

export const isXKey = (k: string): k is XKey => k in en && (k.startsWith('xp.') || k === 'caption.stamp')

/** Keys a language does not translate yet (tests). */
export const untranslated = (lang: Lang): XKey[] => (lang === 'en' ? [] : Object.keys(en).filter((k): k is XKey => isXKey(k) && !wordsOf(lang).text[k]))

/** An experience string in `lang` (English when a translation is missing). */
export const xtIn = (lang: Lang, key: XKey, vars?: Vars): string => translate(lang, key, vars)

/** An experience string in the current language. */
export const xt = (key: XKey, vars?: Vars) => xtIn(getLang(), key, vars)

export type XT = (key: XKey, vars?: Vars) => string

/** React: re-renders when the language changes. */
export function useXT(): XT {
  const lang = useLang()
  return (key, vars) => xtIn(lang, key, vars)
}
