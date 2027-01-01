import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, LocateFixed } from 'lucide-react'
import { localNamespace } from '../../adapters/platform'
import { versoAgent, type Language, type Speller } from '../../verso-agent/index'
import { loadSpeller } from '../spelling/dictionary'
import { paragraphWords } from '../spelling/words'
import { useSavedWords } from '../spelling/preferences'
import { personalSpeller } from '../spelling/remembered'
import { textKinds, type Block } from './articleText'
import { textRange } from './RichField'
import './writingProof.css'

export type Correction = { index: number; id: string; from: number; to: number; original: string }
type Offer = Correction & {
  kind: 'grammar' | 'spelling' | 'style'
  explanation?: string
  choices: string[]
}
const signature = (item: Correction) => [item.id, item.from, item.original].join(':')
const chunk = 12
export function WritingProof({
  blocks,
  lang,
  fr,
  start,
  accept,
  locate,
}: {
  blocks: Block[]
  lang: Language
  fr: boolean
  start: number
  accept: (item: Correction, text: string) => void
  locate: (item: Correction) => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const root = useRef<HTMLElement>(null)
  const [book, load] = useState<Speller>()
  const [failed, fail] = useState(false)
  const [ignored, ignore] = useState<string[]>([])
  const [page, turn] = useState(Math.floor(start / chunk))
  const [selected, select] = useState('')
  const offset = Math.max(0, Math.min(page, Math.floor((blocks.length - 1) / chunk))) * chunk
  const extra = useSavedWords(localNamespace(), lang)
  useEffect(() => {
    let live = true
    loadSpeller(lang).then(
      (next) => {
        if (live) load(next)
      },
      () => {
        if (live) fail(true)
      },
    )
    return () => {
      live = false
    }
  }, [lang])
  const offers = useMemo(() => {
    const plan = versoAgent.context(versoAgent.start(lang).brief, 'article', 'paragraph')
    const personal = personalSpeller(extra, lang)
    const list: Offer[] = []
    const push = (item: Offer) => {
      if (!ignored.includes(signature(item))) list.push(item)
    }
    // Bound both dictionary suggestions and rendering even in long books.
    for (
      let index = offset;
      index < Math.min(offset + chunk, blocks.length) && list.length < 20;
      index++
    ) {
      const { text, id, kind } = blocks[index]
      if (!textKinds.includes(kind)) continue
      if (kind !== 'h2' && kind !== 'h3')
        for (const finding of versoAgent.reviewSentence(text, plan, extra)) {
          push({
            ...finding,
            index,
            id,
            kind: finding.category === 'style' ? 'style' : 'grammar',
            choices: [finding.suggestion],
          })
          if (list.length >= 20) break
        }
      if (!book) continue
      let from = 0
      for (const line of text.split('\n')) {
        if (list.length >= 20) break
        for (const word of paragraphWords(line, 0, (key) => book.has(key) || !!personal?.has(key))) {
          const point = { index, id, from: from + word.from, to: from + word.to, original: word.text }
          if (
            ignored.includes(signature(point)) ||
            list.some((o) => o.id === id && o.from === point.from)
          )
            continue
          const choices = [
            ...new Set([...(personal?.suggest(word.text) || []), ...book.suggest(word.text)]),
          ].slice(0, 4)
          push({ ...point, kind: 'spelling', choices })
          if (list.length >= 20) break
        }
        from += line.length + 1
      }
    }
    return list
  }, [blocks, book, extra, lang, offset, ignored])
  const activeIndex = Math.max(0, offers.findIndex(item => signature(item) === selected))
  const active = offers[activeIndex]
  // The navigator never changes the draft or keyboard focus. Only the
  // explicit Show passage action hands the exact validated span to the editor.
  function rangeFor(item: Correction) {
    const field = root.current?.closest('dialog')?.querySelector<HTMLElement>('[data-block-index="' + item.index + '"] .ab-field')
    if (!field || field.textContent?.slice(item.from,item.to) !== item.original) return
    const range = textRange(field,item)
    if (range.toString() === item.original) return {field,range}
  }
  function navigate(delta: number) {
    const index = activeIndex + delta
    const item = offers[index]
    if (!item) return
    select(signature(item))
    const card = root.current?.querySelectorAll<HTMLElement>('[data-issue]')[index]
    const inspector = root.current?.closest<HTMLElement>('#wr-properties')
    if (card && inspector) {
      const r = card.getBoundingClientRect(), viewport = inspector.getBoundingClientRect()
      if (r.bottom > viewport.bottom) inspector.scrollTop += r.bottom - viewport.bottom + 12
      else if (r.top < viewport.top) inspector.scrollTop += r.top - viewport.top - 12
    }
    if (!matchMedia('(min-width:1101px)').matches) return
    const target = rangeFor(item)
    const story = target?.field.closest<HTMLElement>('.ar-story')
    if (target && story) {
      const r = target.range.getBoundingClientRect(), viewport = story.getBoundingClientRect()
      if (r.bottom > viewport.bottom - 20 || r.top < viewport.top + 20)
        story.scrollTop += r.top - viewport.top - viewport.height / 3
    }
  }
  useLayoutEffect(() => {
    if (!CSS.highlights || typeof Highlight === 'undefined') return
    const spelling = new Highlight(), grammar = new Highlight(), current = new Highlight()
    for (const item of offers) {
      const target = rangeFor(item)
      if (!target) continue
      (item.kind === 'spelling' ? spelling : grammar).add(target.range)
      if (active === item) current.add(target.range)
    }
    CSS.highlights.set('wr-spelling', spelling)
    CSS.highlights.set('wr-grammar', grammar)
    CSS.highlights.set('wr-current-issue', current)
    return () => {
      CSS.highlights.delete('wr-spelling')
      CSS.highlights.delete('wr-grammar')
      CSS.highlights.delete('wr-current-issue')
    }
  }, [offers,active])
  return (
    <section className="wr-proof" ref={root}>
      <header>
        <strong>
          {offers.length === 20 ? '20+' : offers.length} {t('suggestions', 'suggestions')}
        </strong>
        <small>{lang.toUpperCase()}</small>
        <div className="wr-proof-navigation" role="group" aria-label={t('Suggestion navigation','Navigation des suggestions')}>
          <small aria-live="polite">{offers.length ? activeIndex + 1 : 0} / {offers.length}{offers.length === 20 ? '+' : ''}</small>
          <button type="button" disabled={!activeIndex} aria-label={t('Previous suggestion','Suggestion précédente')} onClick={()=>navigate(-1)}><ChevronUp size={16}/></button>
          <button type="button" disabled={!active || activeIndex >= offers.length - 1} aria-label={t('Next suggestion','Suggestion suivante')} onClick={()=>navigate(1)}><ChevronDown size={16}/></button>
        </div>
      </header>
      {!!blocks.length && (
        <nav aria-label={t('Review range','Plage de révision')}>
          <button
            disabled={!offset}
            aria-label={t('Previous passages', 'Passages précédents')}
            onClick={() => turn(offset / chunk - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <small>{t('Blocks','Blocs')} {offset + 1}–{Math.min(offset + chunk, blocks.length)} / {blocks.length}</small>
          <button
            disabled={offset + chunk >= blocks.length}
            aria-label={t('Next passages', 'Passages suivants')}
            onClick={() => turn(offset / chunk + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      )}
      {failed ? (
        <p role="alert">
          {t(
            'Dictionary unavailable. Grammar checks remain active.',
            'Dictionnaire indisponible. La grammaire reste active.',
          )}
        </p>
      ) : !book ? (
        <progress />
      ) : (
        !offers.length && (
          <p>
            {t('No more suggestions in these passages.', 'Aucune autre suggestion dans ces passages.')}
          </p>
        )
      )}
      {offers.map((item) => (
        <Suggestion
          key={signature(item)}
          item={item}
          current={active===item}
          locate={()=>locate(item)}
          fr={fr}
          accept={(value) => accept(item, value)}
          ignore={() => ignore(previous=>[...previous, signature(item)])}
        />
      ))}
    </section>
  )
}
function Suggestion({
  item,
  current,
  locate,
  fr,
  accept,
  ignore,
}: {
  item: Offer
  current:boolean
  locate:()=>void
  fr: boolean
  accept: (value: string) => void
  ignore: () => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [value, choose] = useState(item.choices[0] || '')
  return (
    <section data-issue={item.kind} data-current={current} aria-current={current ? 'true' : undefined}>
      <header>
      <strong>
        {item.kind === 'spelling'
          ? t('Spelling', 'Orthographe')
          : item.kind === 'grammar'
            ? t('Grammar', 'Grammaire')
            : 'Style'}
      </strong>
      <small>{t('Passage','Passage')} {item.index+1}</small>
      </header>
      <div>
        <del>{item.original}</del> →
        {item.choices.length > 1 ? (
          <select
            aria-label={t('Replacement', 'Remplacement')}
            value={value}
            onChange={(e) => choose(e.target.value)}
          >
            {item.choices.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : (
          value && <ins>{value}</ins>
        )}
      </div>
      {item.explanation && <p>{item.explanation}</p>}
      <footer>
        {value && <button className="wr-proof-accept" onClick={() => accept(value)}>{t('Accept', 'Accepter')}</button>}
        <button onClick={ignore}>{t('Ignore', 'Ignorer')}</button>
        {current&&<button type="button" className="wr-proof-locate" onClick={locate}><LocateFixed size={14}/>{t('Show passage','Afficher le passage')}</button>}
      </footer>
    </section>
  )
}
