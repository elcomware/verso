import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, ChevronUp, Languages } from 'lucide-react'
import { localNamespace } from '../../adapters/platform'
import { useModalFocus } from '../../ui/useModalFocus'
import { Mark } from '../../ui/UI'
import type { Article, ArticleLocale } from './articlePlan'
import { segments, translatedDraft, type Version } from './translation'
import './translationReview.css'

// One compare-and-swap per approval. A second window must not silently replace
// another review. The source document and its editing history are never written.
function review(scope: string, key: string, update?: Version) {
  const active = () => scope && scope === localNamespace() && !scope.includes('.pending.')
  return new Promise<Version>((resolve, reject) => {
    if (!active()) return reject(Error())
    const request = indexedDB.open(scope + '.writing-translations', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('reviews')
    let blocked = false
    request.onblocked = request.onerror = () => {
      blocked = true
      reject(Error())
    }
    request.onsuccess = () => {
      const db = request.result
      try {
        if (blocked || !active()) throw Error()
        const tx = db.transaction('reviews', update ? 'readwrite' : 'readonly')
        const store = tx.objectStore('reviews')
        const read = store.get(key)
        let data: Version
        read.onsuccess = () => {
          data = read.result ?? { version: 0, approved: {} }
          if (
            !active() ||
            !Number.isSafeInteger(data.version) ||
            !data.approved ||
            typeof data.approved !== 'object' ||
            (update && update.version !== data.version)
          )
            return tx.abort()
          if (update) {
            data = { ...update, version: data.version + 1 }
            store.put(data, key)
          }
        }
        tx.oncomplete = () => (active() ? resolve(data) : reject(Error()))
        tx.onabort = () => reject(Error())
      } catch (e) {
        reject(e)
      } finally {
        db.close()
      }
    }
  })
}
type Props = {
  article: Article
  fr: boolean
  close: () => void
  save: (draft: Article) => Promise<void>
}
export function TranslationReview({ article: a, fr, close, save }: Props) {
  const ref = useModalFocus()
  const [scope] = useState(localNamespace)
  const t = (en: string, f: string) => (fr ? f : en)
  const items = useMemo(() => segments(a), [a])
  const [source, select] = useState<ArticleLocale>(a.locale ?? (fr ? 'fr' : 'en'))
  const target = source === 'en' ? 'fr' : 'en'
  const key = a.id + ':' + source + ':' + target
  const [active, focus] = useState(0)
  const [saved, load] = useState<Version>()
  const [drafts, edit] = useState<Record<string, string>>({})
  const [busy, wait] = useState(false)
  const [created, done] = useState(false)
  const [notice, say] = useState('')
  const [discard, confirm] = useState<false | 'close' | ArticleLocale>(false)
  const locked = useRef(false)
  const problem = t(
    'Could not save or load this review. Reopen it and check local storage.',
    'Impossible de charger ou enregistrer la révision. Rouvrez-la et vérifiez le stockage.',
  )
  useEffect(() => {
    let live = true
    review(scope, key).then(
      (data) => {
        if (!live) return
        const approved: Version['approved'] = {}
        for (const item of items) {
          const record = data.approved[item.key]
          if (
            record?.source === item.source &&
            typeof record.value === 'string' &&
            record.value.trim() &&
            record.value.length <= item.limit
          )
            approved[item.key] = record
        }
        load({ ...data, approved })
        focus(
          Math.max(
            0,
            items.findIndex((s) => !approved[s.key]),
          ),
        )
      },
      () => {
        if (live) say(problem)
      },
    )
    return () => {
      live = false
    }
  }, [key, scope, items, problem])
  const dirty = Object.keys(drafts).length > 0
  function leave(action: 'close' | ArticleLocale, force = false) {
    if (locked.current) return
    if (dirty && !force) {
      confirm(action)
      return
    }
    if (action === 'close') {
      close()
      return
    }
    confirm(false)
    load(undefined)
    edit({})
    done(false)
    say('')
    select(action)
  }
  const row = items[active]
  const value = (k: string) => drafts[k] ?? saved?.approved[k]?.value ?? ''
  const count = items.filter((i) => saved?.approved[i.key] && drafts[i.key] === undefined).length
  const complete = !!items.length && count === items.length && !!a.title.trim()
  function focusSegment(index: number) {
    if (!saved || index < 0 || index >= items.length || locked.current) return
    focus(index)
    ref.current?.querySelectorAll('textarea')[index]?.focus()
  }
  async function apply(copy: boolean) {
    if (!saved || !row || locked.current || scope !== localNamespace()) return
    locked.current = true
    wait(true)
    say('')
    try {
      if (copy) {
        if (!complete || created) return
        await save(translatedDraft(a, target, saved.approved))
        done(true)
        say(t('Translated copy saved.', 'Copie traduite enregistrée.'))
      } else {
        const text = value(row.key)
        if (!text.trim()) return
        const next = await review(scope, key, {
          version: saved.version,
          approved: { ...saved.approved, [row.key]: { source: row.source, value: text } },
        })
        const others = { ...drafts }
        delete others[row.key]
        edit(others)
        load(next)
        done(false)
        const index = items.findIndex(
          (s, i) => i > active && (!next.approved[s.key] || others[s.key] !== undefined),
        )
        const nextIndex =
          index < 0
            ? items.findIndex((s) => !next.approved[s.key] || others[s.key] !== undefined)
            : index
        if (nextIndex >= 0) {
          focus(nextIndex)
          requestAnimationFrame(() => ref.current?.querySelectorAll('textarea')[nextIndex]?.focus())
        }
      }
    } catch {
      say(problem)
    } finally {
      locked.current = false
      wait(false)
    }
  }
  function language(original: boolean) {
    const label = original ? t('Source language', 'Langue source') : t('Target language', 'Langue cible')
    return (
      <label>
        <Languages size={16} />
        {label}
        <select
          aria-label={label}
          disabled={busy}
          value={original ? source : target}
          onChange={(e) =>
            leave(original ? (e.target.value as ArticleLocale) : e.target.value === 'en' ? 'fr' : 'en')
          }
        >
          <option value="en">English</option>
          <option value="fr">Français</option>
        </select>
      </label>
    )
  }
  return (
    <dialog
      className="wr-translation"
      aria-labelledby="translation-heading"
      ref={ref}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (discard) confirm(false)
        else leave('close')
      }}
    >
      <header>
        <Mark size={25} />
        <button disabled={busy} onClick={() => leave('close')}>
          <ArrowLeft size={15} />
          {t('Back to editor', 'Retour à l’éditeur')}
        </button>
        <h2 id="translation-heading">{t('Translation', 'Traduction')}</h2>
        <span className="tr-document-name" title={a.title}>{a.title}</span>
        <div className="tr-progress">
          <span aria-live="polite">
            {count} / {items.length} {t('approved', 'approuvés')}
          </span>
          <progress
            aria-label={t('Passages approved', 'Passages approuvés')}
            value={count}
            max={Math.max(1, items.length)}
          />
        </div>
        <div className="tr-navigation" role="group" aria-label={t('Passage navigation', 'Navigation des passages')}>
          <button
            aria-label={t('Previous passage', 'Passage précédent')}
            title={t('Previous passage', 'Passage précédent')}
            disabled={busy || !saved || active === 0 || !!discard}
            onClick={() => focusSegment(active - 1)}
          >
            <ChevronUp size={16} aria-hidden="true" />
          </button>
          <button
            aria-label={t('Next passage', 'Passage suivant')}
            title={t('Next passage', 'Passage suivant')}
            disabled={busy || !saved || active >= items.length - 1 || !!discard}
            onClick={() => focusSegment(active + 1)}
          >
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
        <button
          className="tr-action"
          disabled={busy || !saved || !row || !value(row.key).trim() || !!discard}
          onClick={() => void apply(false)}
        >
          {t('Approve & next', 'Approuver et continuer')}
        </button>
      </header>
      <div className="tr-layout">
        <aside>
          <strong>{t('Outline', 'Plan')}</strong>
          {items.map((s, i) => (
            <button
              key={s.key}
              aria-current={i === active ? 'step' : undefined}
              disabled={busy || !saved || !!discard}
              onClick={() => focusSegment(i)}
            >
              {saved?.approved[s.key] && drafts[s.key] === undefined ? <Check size={15} /> : i + 1}
              <span>{s.source}</span>
            </button>
          ))}
        </aside>
        <main>
          <div className="tr-languages">
            {language(true)}
            {language(false)}
          </div>
          {!items.length && (
            <p>{t('Write some text before translating.', 'Ajoutez du texte avant de traduire.')}</p>
          )}
          {saved &&
            items.map((s, i) => (
              <section key={s.key} data-current={i === active} data-title={s.key === 'title'}
                data-approved={!!saved.approved[s.key] && drafts[s.key] === undefined}>
                <div lang={source} className="tr-source">
                  <span className="tr-passage-marker" aria-hidden="true">
                    {saved.approved[s.key] && drafts[s.key] === undefined
                      ? <Check size={15} /> : String(i + 1).padStart(2, '0')}
                  </span>
                  {s.source}
                </div>
                <textarea
                  aria-label={t('Translation ', 'Traduction ') + (i + 1)}
                  maxLength={s.limit}
                  lang={target}
                  rows={Math.min(12, Math.max(2, Math.ceil(s.source.length / 54)))}
                  value={value(s.key)}
                  readOnly={busy}
                  placeholder={t('Enter translation', 'Saisissez la traduction')}
                  onFocus={() => focus(i)}
                  onChange={(e) => {
                    const text =
                      s.key === 'title' ? e.target.value.replace(/[\r\n]+/g, ' ') : e.target.value
                    const next = { ...drafts }
                    if (text === (saved.approved[s.key]?.value ?? '')) delete next[s.key]
                    else next[s.key] = text
                    edit(next)
                    say('')
                  }}
                />
              </section>
            ))}
        </main>
      </div>
      <footer>
        {discard ? (
          <>
            <button onClick={() => confirm(false)}>{t('Keep editing', 'Continuer')}</button>
            <button onClick={() => leave(discard, true)}>
              {t('Discard unapproved edits', 'Abandonner les changements non approuvés')}
            </button>
          </>
        ) : (
          <>
            <span className="tr-current-passage">{items.length
              ? t(`Passage ${active + 1} of ${items.length}`, `Passage ${active + 1} sur ${items.length}`)
              : t('No passages', 'Aucun passage')}</span>
            <span role="status">
              {notice ||
                t('Approvals are saved on this device.', 'Les validations restent sur cet appareil.')}
            </span>
            <button disabled={!complete || busy || created} onClick={() => void apply(true)}>
              {t('Save translated copy', 'Enregistrer une copie traduite')}
            </button>
          </>
        )}
      </footer>
    </dialog>
  )
}
