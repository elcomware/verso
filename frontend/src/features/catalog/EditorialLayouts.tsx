import { usePolicy } from '../../app/Policy'
import { useMemo, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import type { Format, Locale, Page } from '../projects/model'
import { Preview } from '../rendering/Preview'
import {
  campaigns,
  categories,
  categoryName,
  editorialMatches,
  editorialNotice,
  editorialPage,
} from './EditorialData'
import './editorialLayouts.css'
export function EditorialLayouts({
  format,
  locale,
  term,
  apply,
  createSeries,
}: {
  format: Format
  locale: Locale
  term: string
  apply: (page: Page) => void
  createSeries?: (pages: Page[]) => void
}) {
  const rights = usePolicy()
  const [light, setLight] = useState(true)
  const [selection, select] = useState({ term, category: -1 })
  // A previous category choice should never mask matches from a new search.
  const current = selection.term === term ? selection.category : -1
  const matches = useMemo(() => editorialMatches(term), [term])
  const cards = useMemo(
    () =>
      matches
        .filter((c) => current < 0 || c.category === current)
        .map((c) => ({ c, p: editorialPage(c, format, light) })),
    [matches, current, format, light],
  )
  if (!cards.length || !rights.enabled('collection.editorial') || !rights.enabled('tool.templates'))
    return null
  const fr = locale === 'fr'
  return (
    <section className="editorial-set" aria-label={fr ? 'Campagnes' : 'Editorial layouts'}>
      <header>
        {createSeries ? <p>{rights.fr
          ? 'Chaque modèle comprend un visuel, une légende et un texte alternatif modifiables. Choisissez une page ou un carrousel complet.'
          : 'Each layout includes an editable graphic, caption and alt text. Choose one page or use a full carousel.'}</p> :
          <strong>{fr ? 'Campagnes' : 'Editorial layouts'}</strong>}
        <select
          aria-label={fr ? 'Type de campagne' : 'Editorial category'}
          value={current}
          onChange={(e) => select({ term, category: Number(e.target.value) })}
        >
          <option value={-1}>
            {fr ? 'Toutes les catégories' : 'All categories'} ({matches.length})
          </option>
          {categories.map((category, i) =>
            matches.some((c) => c.category === i) ? (
              <option key={i} value={i}>
                {category[locale]}
              </option>
            ) : null,
          )}
        </select>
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
          const series = c.series ? campaigns.filter((item) => item.series === c.series) : []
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
              {createSeries && series.length > 1 && series[0] === c && series.length <= rights.pages && (
                <button
                  type="button"
                  className="editorial-series"
                  onClick={() => createSeries(series.map((item) => editorialPage(item, format, light)))}
                >
                  {fr ? 'Utiliser le carrousel complet' : 'Use full carousel'} · {series.length}
                </button>
              )}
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
