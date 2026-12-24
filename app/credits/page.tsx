import type { Metadata } from 'next'
import { PBR_CREDITS, SOURCED_REGISTRY, type SourcedCredit } from '../../src/museum/config/sourcedRegistry.generated'
import cc0Library from '../../public/models/cc0/CREDITS.json'
import { pages } from '../../src/museum/i18n/more/pages'
import { isLang } from '../../src/museum/i18n/core'
import { rich } from '../../src/museum/i18n/rich'
import { TYPEFACES } from '../../src/museum/i18n/typefaces'
import { alternates, spoken, titled, type Search, type Spoken } from '../../src/museum/i18n/page'
import { PageLang } from '../PageLang'
import './credits.css'

/**
 * /credits — every 3D model and material the pavilion uses that was made by someone else
 * (GRAND §5.3): the sourced models (scripts/optimize-sourced.mjs → the generated registry), the
 * ambientCG material library, and the Poly Haven props of the original build. Each line names
 * the work, its author, where it was found and its licence, with a link to both; works under
 * CC BY 4.0 carry their attribution line as the licence asks.
 */

type Props = { searchParams: Search }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const s = await spoken(searchParams)
  const p = s.part(pages)
  return { title: titled(s, p('credits.title')), description: p('credits.about'), alternates: alternates('/credits') }
}

const licenceName = (s: Spoken, l: SourcedCredit['license']) => (l === 'CC0' ? s.part(pages)('credits.cc0') : l === 'PD' ? s.t('info.pd') : 'CC BY 4.0')

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** The letters of the languages the museum speaks. */
const FACES = TYPEFACES.filter((f) => f.for.some(isLang))

interface Row {
  key: string
  credit: SourcedCredit
}

/** Titles, authors and attribution lines stay as their makers wrote them. */
function CreditList({ rows, s }: { rows: Row[]; s: Spoken }) {
  return (
    <ul className="credits-list" dir="ltr">
      {rows.map(({ key, credit: c }) => (
        <li key={key} className="credits-item">
          <p className="credits-title" lang="en">{c.title}</p>
          <p className="credits-meta">
            <span>{c.author}</span>
            {' · '}
            <a href={c.source} target="_blank" rel="noopener noreferrer">
              {hostOf(c.source)}
            </a>
            {' · '}
            <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license">
              {licenceName(s, c.license)}
            </a>
          </p>
          {c.license === 'CC-BY-4.0' && <p className="credits-attribution" lang="en">{c.attribution}</p>}
        </li>
      ))}
    </ul>
  )
}

interface Cc0Model {
  id: string
  name: string
  authors: string[]
  url: string
}

export default async function CreditsPage({ searchParams }: Props) {
  const s = await spoken(searchParams)
  const p = s.part(pages)
  const models: Row[] = Object.entries(SOURCED_REGISTRY)
    .map(([slug, e]) => ({ key: slug, credit: e.credit }))
    .sort((a, b) => a.credit.title.localeCompare(b.credit.title))
  const ccBy = models.filter((r) => r.credit.license === 'CC-BY-4.0')
  const others = models.filter((r) => r.credit.license !== 'CC-BY-4.0')
  const materials: Row[] = PBR_CREDITS.map((c) => ({ key: c.title, credit: c }))
  const props: Row[] = ((cc0Library as { models?: Cc0Model[] }).models ?? []).map((m) => ({
    key: m.id,
    credit: { title: m.name, author: m.authors.join(', '), source: m.url, license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: '' },
  }))
  return (
    <main className="credits-root" lang={s.tag} dir={s.dir}>
      <PageLang tag={s.tag} dir={s.dir} />
      <div className="credits-page">
        <header className="credits-head">
          <p className="credits-kicker">{s.t('site.name')}</p>
          <h1>{p('credits.title')}</h1>
          <p className="credits-lede">
            {p('credits.lead')}
          </p>
          <p className="credits-back">
            <a href={s.to('/')}>{p('page.back')}</a>
          </p>
        </header>

        <section aria-labelledby="by">
          <h2 id="by">{p('credits.by')}</h2>
          <p className="credits-note">{p('credits.by.text')}</p>
          <CreditList s={s} rows={ccBy} />
        </section>

        <section aria-labelledby="models">
          <h2 id="models">{p('credits.models')}</h2>
          <p className="credits-note">{p('credits.models.text')}</p>
          <CreditList s={s} rows={others} />
        </section>

        <section aria-labelledby="materials">
          <h2 id="materials">{p('credits.materials')}</h2>
          <p className="credits-note">{p('credits.materials.text')}</p>
          <CreditList s={s} rows={materials} />
        </section>

        {props.length > 0 && (
          <section aria-labelledby="props">
            <h2 id="props">{p('credits.props')}</h2>
            <CreditList s={s} rows={props} />
          </section>
        )}

        <section aria-labelledby="type">
          <h2 id="type">{p('credits.type')}</h2>
          <p className="credits-note">
            {rich(p('credits.type.latin'), {
              cormorant: <a lang="en" href="https://fonts.google.com/specimen/Cormorant+Garamond">Cormorant Garamond</a>,
              inter: <a lang="en" href="https://fonts.google.com/specimen/Inter">Inter</a>,
            })}{' '}
            {p('credits.type.india')}
          </p>
          <ul className="credits-list" lang="en" dir="ltr">
            {FACES.map((f) => (
              <li key={f.name} className="credits-item">
                <p className="credits-title">{f.name}</p>
                <p className="credits-meta">
                  <span>{f.by}</span>
                  {' · '}
                  <a href={f.href} target="_blank" rel="noopener noreferrer">
                    fonts.google.com
                  </a>
                  {' · SIL OFL 1.1'}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
