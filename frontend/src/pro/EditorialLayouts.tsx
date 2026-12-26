import {usePolicy} from '../Policy'
import { useMemo, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import type { Format, Locale, Page } from '../model'
import { Preview } from '../Preview'
import { categoryName, editorialMatches, editorialNotice, editorialPage } from './EditorialData'
import './editorialLayouts.css'
export function EditorialLayouts({
  format,
  locale,
  term,
  apply,
}: {
  format: Format
  locale: Locale
  term: string
  apply: (page: Page) => void
}) {
  const rights=usePolicy()
  const [light, setLight] = useState(true)
  const cards = useMemo(
    () => editorialMatches(term).map((c) => ({ c, p: editorialPage(c, format, light) })),
    [term, format, light],
  )
  if (!cards.length||!rights.enabled('collection.editorial')||!rights.enabled('tool.templates')) return null
  const fr = locale === 'fr'
  return (
    <section className="editorial-set" aria-label={fr ? 'Campagnes' : 'Editorial layouts'}>
      <header>
        <strong>{fr ? 'Campagnes' : 'Editorial layouts'}</strong>
        <div role="group" aria-label={fr ? 'Tonalité' : 'Layout tone'}>
          {[true, false].map((t) => (
            <button key={String(t)} type="button" aria-pressed={light === t} onClick={() => setLight(t)}>
              {t ? <Sun size={15} /> : <Moon size={15} />}{' '}
              {t ? (fr ? 'Clair' : 'Light') : fr ? 'Sombre' : 'Dark'}
            </button>
          ))}
        </div>
      </header>
      <div className={'editorial-cards ' + format}>
        {cards.map(({ c, p }) => {
          const copy = p[locale],
            note = editorialNotice(p, locale)
          return (
            <article key={c.id}>
              <button
                type="button"
                className="editorial-card"
                onClick={() => apply(editorialPage(c, format, light))}
                aria-label={(fr ? 'Utiliser ' : 'Use ') + copy.title + (note ? ' · ' + note : '')}
              >
                <Preview p={p} format={format} lang={locale} />
                <small>{categoryName(c, locale)}</small>
                <b>{copy.title}</b>
                {note && <span>{note}</span>}
              </button>
              <details>
                <summary>{fr ? 'Texte et description' : 'Caption & alt text'}</summary>
                <p>{copy.caption}</p>
                <b>{fr ? 'Texte alternatif' : 'Alt text'}</b>
                <p>{copy.alt}</p>
              </details>
            </article>
          )
        })}
      </div>
    </section>
  )
}
