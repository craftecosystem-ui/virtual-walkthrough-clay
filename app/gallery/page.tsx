import type { Metadata } from 'next'
import { preconnect } from 'react-dom'
import { pages } from '../../src/museum/i18n/more/pages'
import { alternates, spoken, titled, type Search } from '../../src/museum/i18n/page'
import { MuseumClient } from '../MuseumClient'
import { searchWords } from '../../src/server/sutradhar'
import { linkCard } from '../linkCard'
import { farHost } from '../../src/museum/utils/far'

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const s = await spoken(searchParams)
  const w = await searchWords(s.lang)
  return { title: titled(s, s.part(pages)('page.gallery')), ...(w.description ? { description: w.description } : {}), alternates: alternates('/gallery', s.langs), ...linkCard(w, s) }
}

/** The 3D pavilion (default exhibition). A fully client-side WebGL experience; this page is its host. */
export default function GalleryPage() {
  if (farHost) preconnect(farHost, { crossOrigin: 'anonymous' }) // the large files are asked for there
  return <MuseumClient />
}
