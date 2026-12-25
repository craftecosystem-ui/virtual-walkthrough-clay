/** What a search engine lists and a messenger shows of a link: the museum's own words, or the curators' (server/sutradhar.ts `search`). */
import type { Metadata } from 'next'

const TITLE = 'Clay Traditions — Virtual Pavilion'
const DESCRIPTION =
  'Earth, water, hand and fire — walk through a virtual pavilion of three Indian clay traditions, in your browser.'
const PICTURE = { url: '/brand/og-image.jpg', width: 1200, height: 630, alt: 'Clay Traditions — Virtual Pavilion' }

export interface Words { title?: string; description?: string; picture?: string }

export function linkCard(w: Words = {}): Metadata {
  const title = w.title || TITLE
  const description = w.description || DESCRIPTION
  const picture = w.picture ? { url: w.picture, alt: title } : PICTURE
  return {
    openGraph: { type: 'website', siteName: 'Clay Traditions', title, description, images: [picture] },
    twitter: { card: 'summary_large_image', title, description, images: [picture.url] },
  }
}
