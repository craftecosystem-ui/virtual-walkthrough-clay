/** What stands on the home page (app/page.tsx): its sections, cards and pictures. Its words are in i18n/more/home.ts. Curators choose and order all of it in Sutradhar. */
import type { home } from '../i18n/more/home'

type SpaceId = keyof typeof home extends infer K ? (K extends `home.space.${infer I}` ? (I extends `${string}.text` ? never : I) : never) : never

export const NAV = ['about', 'spaces', 'experience', 'visit', 'access'] as const

/** Their names and lines are `home.space.<id>` in ../i18n/more/home.ts. */
export const SPACES: { id: SpaceId; image: string; wide?: boolean }[] = [
  { id: 'entrance-court', image: 'forecourt.jpg', wide: true },
  { id: 'annex', image: 'annex.jpg' },
  { id: 'entry-e', image: 'entry.jpg' },
  { id: 'inner', image: 'oculus.jpg', wide: true },
  { id: 'ring-a', image: 'gallery-a.jpg' },
  { id: 'ring-b', image: 'gallery-b.jpg' },
  { id: 'ring-c', image: 'gallery-c.jpg' },
  { id: 'duplex', image: 'balcony.jpg' },
  { id: 'hallway-d', image: 'hallway.jpg' },
  { id: 'parikrama-west', image: 'parikrama.jpg', wide: true },
  { id: 'atlas', image: 'atlas.jpg' },
  { id: 'theatre', image: 'theatre.jpg' },
  { id: 'library', image: 'library.jpg' },
  { id: 'shop', image: 'haat.jpg' },
  { id: 'sphere-well', image: 'sphere-well.jpg' },
]

export interface Feature {
  id: 'tour' | 'rides' | 'info' | 'inspect' | 'light' | 'passport' | 'photo'
  image: string
  /** Second image, revealed diagonally (used for the time-of-day pair). */
  pair?: { image: string; labels: ['time.golden', 'time.night'] }
  large?: boolean
  link?: { href: string; label: 'home.exp.tour' }
}

/** Their titles and texts are `home.feature.<id>` in ../i18n/more/home.ts. */
export const FEATURES: Feature[] = [
  { id: 'tour', image: 'f-tour.jpg', large: true, link: { href: '/gallery?autostart&tour', label: 'home.exp.tour' } },
  { id: 'rides', image: 'f-rides.jpg' },
  { id: 'info', image: 'f-info.jpg' },
  { id: 'inspect', image: 'f-inspect.jpg' },
  { id: 'light', image: 'f-golden.jpg', pair: { image: 'f-night.jpg', labels: ['time.golden', 'time.night'] } },
  { id: 'passport', image: 'f-passport.jpg' },
  { id: 'photo', image: 'f-photo.jpg' },
]

/** Sections below the picture at the top, in their order. */
export const SECTIONS = [['about', 'The exhibition'], ['exhibitions', 'Exhibitions'], ['spaces', 'Rooms'], ['experience', 'What one can do'], ['visit', 'How to visit'], ['access', 'For everyone'], ['partners', 'Presented by'], ['closing', 'The last picture']] as const
