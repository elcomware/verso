import { patterns, patternDesign } from '../backgrounds/PatternDesigns'
import { usePolicy } from '../../app/Policy'
import { useState } from 'react'
import { ChevronLeft, FilePlus2, Search } from 'lucide-react'
import { EditorialLayouts } from './EditorialLayouts'
import { editorialMatches } from './EditorialData'
import { Art, gallery } from './Art'
import { buildDesign } from './catalog'
import { Preview } from '../rendering/Preview'
import type { Format, Locale, Page } from '../projects/model'
import './pageLayouts.css'

type Props = {
  format: Format
  locale: Locale
  page: number
  starters: { name: string; page: Page; category: string }[]
  useLayout: (index: number) => void
  apply: (page: Page) => void
}

// The same photographic collections as New content. Here a selection replaces
// just one page of the existing project and keeps its timeline position.
export function PageLayouts({ format, locale, page, starters, useLayout, apply }: Props) {
  const rights = usePolicy()
  const [term, search] = useState('')
  const [waiting, wait] = useState(false)
  const [failed, error] = useState(false)
  const [album, choose] = useState<{ name: string; pages: Page[] }>()
  const matches = (...labels: string[]) => labels.join(' ').toLowerCase().includes(term.trim().toLowerCase())
  const designs = patterns.filter(b => matches(b.name,'patterns editable backgrounds motifs sans photo'))
  const results = gallery.filter(([, name, category]) => matches(name, category))
  const options = starters.map((item, i) => ({ ...item, i })).filter((s) => matches(s.name, s.category))
  async function view(id: string, name: string) {
    wait(true)
    error(false)
    try {
      const { pages } = await buildDesign(id, format, locale)
      choose({ name, pages })
    } catch {
      error(true)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="page-layouts">
      <p>Replace page {page} only. Undo restores your previous layout.</p>
      {album ? (
        <>
          <button className="lineBtn" onClick={() => choose(undefined)}>
            <ChevronLeft />
            All templates
          </button>
          <div className="eyebrow">{album.name}</div>
          <div className="gallery">
            {album.pages.map((p, i) => (
              <button
                key={p.id}
                className="tile"
                aria-label={'Use ' + album.name + ' page ' + (i + 1)}
                onClick={() => apply(p)}
              >
                <Preview p={p} lang={locale} format={format} />
                <span>Page {i + 1}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="layout-search">
            <Search />
            <input
              aria-label="Find a page template"
              placeholder="Search templates"
              type="search"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {!term && (
            <button className="lineBtn" onClick={() => useLayout(-1)}>
              <FilePlus2 />
              Blank canvas
            </button>
          )}
          {waiting && <p role="status">Preparing pages…</p>}
          {failed && <p role="alert">These previews could not load. Try again.</p>}
          {!designs.length && !options.length && !results.length && !editorialMatches(term).length && (
            <p role="status">No templates found. Try another name or category.</p>
          )}
          {designs.length>0 && <details open={!!term} className="pattern-drawer">
            <summary>{locale==='fr'?'Motifs modifiables':'Editable patterns'} · {designs.length}</summary>
            <div className="gallery">{designs.map(brief=>{
              const page=patternDesign(brief,format,locale).pages[0]
              const key = 'background.' + brief.style
              const unavailable = !rights.enabled(key)
              return <button key={brief.id} className="tile" disabled={unavailable} onClick={()=>apply(page)}>
                <Preview p={page} format={format} lang={locale}/><span>{brief.name}</span>
                {unavailable && <small>{rights.unlock(key)}</small>}
              </button>
            })}</div>
          </details>}
          {results.length > 0 && (
            <div className="eyebrow">
              Collections <span>{results.length}</span>
            </div>
          )}
          <div className="gallery">
            {results.map(([id, name, , n]) => (
              <button
                key={id}
                className="tile"
                aria-label={'View ' + name + ' pages'}
                disabled={waiting}
                onClick={() => void view(id, name)}
              >
                <Art id={id} />
                <span>{name}</span>
                <small>{n === 1 ? '1 page' : n + ' pages'}</small>
              </button>
            ))}
          </div>
          <EditorialLayouts format={format} locale={locale} term={term} apply={apply} />
          {options.length > 0 && (
            <div className="eyebrow">
              Single layouts <span>{options.length}</span>
            </div>
          )}
          <div className="gallery">
            {options.map(({ name, page: p, i }) => (
              <button key={i} className="tile" onClick={() => useLayout(i)}>
                <Preview p={p} lang={locale} format={format} />
                <span>{name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
