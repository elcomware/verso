import { useState, type ReactNode } from 'react'
import { ArrowRight, Check, Languages, Search, X } from 'lucide-react'
import { Preview } from './Preview'
import { type Locale, type Page } from './model'
import './desk.css'

type Starter = { name: string; category: string; page: Page }
type Props = {
  starters: Starter[]
  start: (s: Starter, lang: Locale) => void
  children: ReactNode
  locale: Locale
}

export function Desk({ starters, start, children, locale }: Props) {
  const [filter, choose] = useState('All')
  const [query, search] = useState('')
  const [lang, change] = useState(locale)
  const [name, pick] = useState('')
  const visible = starters.filter(
    (s) =>
      (filter === 'All' || s.category === filter) &&
      [s.name, s.category, s.page[lang].title, s.page[lang].label, s.page[lang].alt]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const active = visible.find((s) => s.name === name) ?? visible[0]
  return (
    <div className="project-desk">
      <section className="library-shelf" aria-label="Your projects">
        {children}
      </section>
      <section className="collection">
        <div className="desk-heading">
          <h1>Create a post</h1>
          <label className="desk-search">
            <Search />
            <input
              type="search"
              aria-label="Find a template"
              value={query}
              placeholder="Find a template"
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
        <div className="desk-tabs" aria-label="Template categories">
          {['All', ...new Set(starters.map((s) => s.category))].map((v) => (
            <button
              key={v}
              aria-pressed={filter === v}
              onClick={() => {
                choose(v)
                pick('')
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <div className="desk-grid">
          {visible.map((s) => (
            <button
              className="desk-item"
              aria-pressed={active === s}
              key={s.name}
              onClick={() => pick(s.name)}
              onDoubleClick={() => start(s, lang)}
            >
              <Preview p={s.page} lang={lang} />
              <span>
                {s.name}
                {active === s && <Check />}
              </span>
            </button>
          ))}
        </div>
        {!visible.length && (
          <button
            onClick={() => {
              search('')
              choose('All')
            }}
          >
            <X />
            No matches. Clear filters
          </button>
        )}
      </section>
      {active && (
        <section className="desk-proof" aria-label="Template preview">
          <div className="proof-head">
            <strong>Preview</strong>
            <label>
              <Languages />
              <select
                aria-label="Template language"
                value={lang}
                onChange={(e) => change(e.target.value as Locale)}
              >
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
            </label>
          </div>
          <div className="proof-art">
            <Preview p={active.page} lang={lang} scale={0.8} />
          </div>
          <div className="proof-heading">
            <h2>{active.name}</h2>
            <small>Portrait · 1080 × 1350</small>
          </div>
          <button className="start-post" onClick={() => start(active, lang)}>
            Use template <ArrowRight />
          </button>
          <div className="proof-caption">
            <strong>Caption</strong>
            <p>{active.page[lang].caption}</p>
          </div>
        </section>
      )}
    </div>
  )
}
