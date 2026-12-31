import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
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
}: {
  blocks: Block[]
  lang: Language
  fr: boolean
  start: number
  accept: (item: Correction, text: string) => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const root = useRef<HTMLElement>(null)
  const [book, load] = useState<Speller>()
  const [failed, fail] = useState(false)
  const [ignored, ignore] = useState<string[]>([])
  const [page, turn] = useState(Math.floor(start / chunk))
  const offset = Math.min(page, Math.floor((blocks.length - 1) / chunk)) * chunk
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
  useLayoutEffect(() => {
    if (!CSS.highlights || typeof Highlight === 'undefined') return
    const owner = root.current?.closest('dialog')
    const spelling = new Highlight(),
      grammar = new Highlight()
    for (const item of offers) {
      const el = owner?.querySelector<HTMLElement>('[data-block-index="' + item.index + '"] .ab-field')
      if (!el || el.textContent?.slice(item.from, item.to) !== item.original) continue
      const range = textRange(el, item)
      if (range.toString() === item.original) (item.kind === 'spelling' ? spelling : grammar).add(range)
    }
    CSS.highlights.set('wr-spelling', spelling)
    CSS.highlights.set('wr-grammar', grammar)
    return () => {
      CSS.highlights.delete('wr-spelling')
      CSS.highlights.delete('wr-grammar')
    }
  }, [offers])
  return (
    <section className="wr-proof" ref={root}>
      <header>
        <strong>
          {offers.length === 20 ? '20+' : offers.length} {t('suggestions', 'suggestions')}
        </strong>
        <small>{lang.toUpperCase()}</small>
      </header>
      {blocks.length > chunk && (
        <nav>
          <button
            disabled={!offset}
            aria-label={t('Previous passages', 'Passages précédents')}
            onClick={() => turn(offset / chunk - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {offset + 1}–{Math.min(offset + chunk, blocks.length)} / {blocks.length}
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
          fr={fr}
          accept={(value) => accept(item, value)}
          ignore={() => ignore([...ignored, signature(item)])}
        />
      ))}
    </section>
  )
}
function Suggestion({
  item,
  fr,
  accept,
  ignore,
}: {
  item: Offer
  fr: boolean
  accept: (value: string) => void
  ignore: () => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [value, choose] = useState(item.choices[0] || '')
  return (
    <section data-issue={item.kind}>
      <strong>
        {item.kind === 'spelling'
          ? t('Spelling', 'Orthographe')
          : item.kind === 'grammar'
            ? t('Grammar', 'Grammaire')
            : 'Style'}
      </strong>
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
        {value && <button onClick={() => accept(value)}>{t('Accept', 'Accepter')}</button>}
        <button onClick={ignore}>{t('Ignore', 'Ignorer')}</button>
      </footer>
    </section>
  )
}
