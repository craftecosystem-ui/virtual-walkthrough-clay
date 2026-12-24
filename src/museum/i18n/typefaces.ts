/** The typefaces the scripts of India are set in (fonts.css), for the credits. Every one of them under the SIL Open Font License: fonts/OFL.txt. */
import type { Lang } from './languages'

export interface Typeface { name: string; by: string; href: string; /** the languages set in it */ for: readonly Lang[] }
const tiro = (name: string, ...f: Lang[]): Typeface => ({ name, by: 'Tiro Typeworks', href: `https://fonts.google.com/specimen/${name.replaceAll(' ', '+')}`, for: f })
const ek = (name: string, ...f: Lang[]): Typeface => ({ ...tiro(name, ...f), by: 'Ek Type' }), noto = (name: string, ...f: Lang[]): Typeface => ({ ...tiro(name, ...f), by: 'Google' })
export const TYPEFACES: readonly Typeface[] = [
  tiro('Tiro Devanagari Hindi', 'hi', 'ne', 'doi', 'kok', 'mai', 'brx'), tiro('Tiro Devanagari Marathi', 'mr'), tiro('Tiro Devanagari Sanskrit', 'sa'), ek('Mukta', 'hi', 'mr', 'ne', 'sa', 'doi', 'kok', 'mai', 'brx'),
  tiro('Tiro Bangla', 'bn', 'as'), { ...tiro('Hind Siliguri', 'bn', 'as'), by: 'Indian Type Foundry' }, noto('Noto Serif Gujarati', 'gu'), ek('Anek Gujarati', 'gu'), tiro('Tiro Gurmukhi', 'pa'), ek('Mukta Mahee', 'pa'),
  tiro('Tiro Kannada', 'kn'), ek('Anek Kannada', 'kn'), noto('Noto Serif Malayalam', 'ml'), ek('Anek Malayalam', 'ml'), noto('Noto Serif Oriya', 'or'), ek('Anek Odia', 'or'), tiro('Tiro Tamil', 'ta'), ek('Mukta Malar', 'ta'),
  tiro('Tiro Telugu', 'te'), ek('Anek Telugu', 'te'), noto('Noto Sans Meetei Mayek', 'mni'), noto('Noto Sans Ol Chiki', 'sat'), noto('Noto Nastaliq Urdu', 'ur', 'ks'), noto('Noto Naskh Arabic', 'ur', 'ks', 'sd'), { ...tiro('Lateef', 'sd'), by: 'SIL Global' },
]
