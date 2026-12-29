import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, SpellCheck, X } from 'lucide-react'
import { loadSpeller } from './dictionary'
import { fieldLanguage, correct, restore, snapshot, writingField, type Snapshot } from './fields'
import { paragraphWords, type Language } from './words'
import { versoAgent } from '../../verso-agent/index.ts'
import { useChecking, useDictionary } from './preferences'
import { maxWords, personalSpeller, saveWords } from './remembered'
import './spelling.css'

type Props = { workspace: string; locale: Language; fr: boolean }
type Field = Props & { field: HTMLElement }
type Dictionary = Awaited<ReturnType<typeof loadSpeller>>

// Check the proposed footprint, including the centre of neighbouring icon
// buttons. Do not walk the whole document when editing a long manuscript.
const controls = 'button,a,input,textarea,select,summary,[contenteditable],[role=button],[role=link]'
function free(x: number, y: number, w: number, h: number, field: HTMLElement) {
  for (const px of [x+w/2, x+1, x+w-1]) for (const py of [y+h/2, y+1, y+h-1]) {
    const hit = document.elementsFromPoint(px, py).find(el => !el.closest('.vs-spelling'))
    if (!hit || field.contains(hit) || hit.closest(controls)) return false
  }
  return true
}

export function Spellcheck(props: Props) {
  return useChecking(props.workspace) ? <ActiveCheck {...props}/> : null
}

function ActiveCheck(props: Props) {
  const [field, select] = useState<HTMLElement>()
  useEffect(() => {
    function focus() {
      const active = document.activeElement
      if (!active?.closest('.vs-spelling')) select(writingField(active) ? active : undefined)
    }
    let frame = 0
    function blur() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(focus)
    }
    focus()
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
    }
  }, [])
  // A native modal makes siblings inert. Keep the control in its top layer.
  return field && createPortal(<Control field={field} {...props}/>, field.closest('dialog[open]') ?? document.body)
}

function Control({field, workspace, locale, fr}: Field) {
  const title = fr ? 'Vérifier l’orthographe' : 'Check spelling'
  const ref = useRef<HTMLDivElement>(null)
  const [review, open] = useState<Snapshot>()
  const [language, setLanguage] = useState<Language>()
  const code = language ?? fieldLanguage(field, locale)
  const start = () => { if (writingField(field)) open(snapshot(field)) }
  function close() {
    if (review) restore(field, review)
    open(undefined)
  }
  useLayoutEffect(() => {
    open(undefined)
    setLanguage(undefined)
    const node = ref.current!
    node.showPopover?.()
    let frame = 0
    function position() {
      const b = field.getBoundingClientRect()
      const w = node.offsetWidth, h = node.offsetHeight
      const viewport = window.visualViewport
      const left = (viewport?.offsetLeft ?? 0) + 8, top = (viewport?.offsetTop ?? 0) + 8
      const right = left + (viewport?.width ?? innerWidth) - 16
      const bottom = top + (viewport?.height ?? innerHeight) - 16
      if (b.bottom < top || b.top > bottom || !field.getClientRects().length) {
        node.style.visibility = 'hidden'
        return
      }
      const panel = node.classList.contains('vs-spelling-panel')
      let x = b.right - w, y = b.bottom + 6
      if (!panel) {
        const side = Math.max(top, Math.min(bottom - h, b.top))
        const candidates = [
          [b.right + 5, side], [b.left - w - 5, side],
          [x, b.top - h - 5], [x, y], [b.left, b.top - h - 5], [b.left, y],
          [right - w, side], [left, side],
        ]
        const place = candidates.find(([px, py]) => px >= left && py >= top && px+w <= right &&
          py+h <= bottom && free(px, py, w, h, field))
        // A dense mobile layout may have no gutter. Use the active field's
        // own trailing inset, never a neighbouring action or another field.
        if (place) [x, y] = place
        else {
          x = b.right - w - 3
          y = b.top + 2
          if (b.width < 120 || b.height < h+2 || x < left || x+w > right || y < top || y+h > bottom ||
              !field.contains(document.elementsFromPoint(x+w/2,y+h/2).find(el=>!el.closest('.vs-spelling')) ?? null)) {
            node.style.visibility = 'hidden'
            return
          }
        }
      } else if (y + h > bottom && b.top - h - 6 >= top) y = b.top - h - 5
      node.style.visibility = ''
      node.style.left = Math.round(Math.max(left, Math.min(right - w, x))) + 'px'
      node.style.top = Math.round(Math.max(top, Math.min(bottom - h, y))) + 'px'
    }
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(position)
    }
    const observer = new ResizeObserver(position)
    observer.observe(field)
    observer.observe(node)
    position()
    field.addEventListener('input', schedule)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      field.removeEventListener('input', schedule)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('resize', schedule)
      node.hidePopover?.()
    }
  }, [field])
  useEffect(() => {
    let composing = false
    const begin = () => { composing = true }
    const end = () => { composing = false }
    const dismiss = () => open(undefined)
    function key(e: KeyboardEvent) {
      if (e.isComposing || composing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
      if (e.key === 'F7' && e.target === field) {
        e.preventDefault(); e.stopPropagation()
        if (review) close()
        else start()
      } else if (e.key === 'Escape' && review) {
        e.preventDefault(); e.stopPropagation()
        close()
      }
    }
    field.addEventListener('compositionstart', begin)
    field.addEventListener('compositionend', end)
    field.addEventListener('input', dismiss)
    field.addEventListener('pointerdown', dismiss)
    window.addEventListener('keydown', key, true)
    return () => {
      field.removeEventListener('compositionstart', begin)
      field.removeEventListener('compositionend', end)
      field.removeEventListener('input', dismiss)
      field.removeEventListener('pointerdown', dismiss)
      window.removeEventListener('keydown', key, true)
    }
  }, [field, review])
  return <div ref={ref} popover="manual" className={'vs-spelling' + (review ? ' vs-spelling-panel' : '')}>
    {!review ? <button type="button" className="vs-spelling-action" aria-label={title} title={title+' · F7'}
      aria-keyshortcuts="F7" onMouseDown={e => e.preventDefault()} onClick={start}><SpellCheck size={17}/></button>
      : <Review key={code} field={field} workspace={workspace} locale={code} fr={fr} saved={review}
        close={close} change={setLanguage}/>}
  </div>
}

function Review({field, workspace, locale, fr, saved, close, change}: Field & {
  saved: Snapshot; close: () => void; change: (lang: Language) => void
}) {
  const t = (en: string, french: string) => fr ? french : en
  const {key, raw, words: extra, failed} = useDictionary(workspace, locale)
  const [ignored, skip] = useState<number[]>([])
  const [book, load] = useState<Dictionary>()
  const [notice, say] = useState('')
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    let live = true
    loadSpeller(locale).then(value => { if (live) load(value) }).catch(() => {
      if (live) say(t('Dictionary unavailable. Try again.', 'Dictionnaire indisponible. Réessayez.'))
    })
    return () => { live = false }
  }, [locale])
  const personal = useMemo(() => personalSpeller(extra, locale), [extra, locale])
  const words = useMemo(() => {
    if (!book) return []
    return paragraphWords(saved.value, saved.from, word => book.has(word) || !!personal?.has(word))
      .filter(w => !ignored.includes(w.from))
  }, [book, personal, saved, ignored])
  const [passed,pass]=useState<number[]>([])
  const grammar=useMemo(()=>{
    // Only the paragraph containing the caret. Never scan a whole book.
    if (field instanceof HTMLInputElement || field.matches('[data-field="title"],.ab-heading') ||
        field.closest('[data-field="title"],h1,h2,h3')) return []
    const from=saved.from>0?saved.value.lastIndexOf('\n',saved.from-1)+1:0
    const until=saved.value.indexOf('\n',saved.from)
    const plan=versoAgent.context(versoAgent.start(locale).brief,'article','paragraph')
    const part=saved.value.slice(from,until<0?undefined:until)
    return versoAgent.reviewSentence(part,plan,extra).map(m=>({...m,from:from+m.from,to:from+m.to}))
  },[field,saved,locale,extra])
  const issue=grammar.find(m=>!passed.includes(m.from))
  const word = words.find(w => w.to >= saved.from) ?? words[0]
  const choices = useMemo(() => {
    if (!word || !book) return []
    const privateChoices = personal?.suggest(word.text) ?? []
    return [...new Set([...privateChoices, ...book.suggest(word.text)].filter(Boolean))].slice(0, 5)
  }, [word, book, personal])
  function update(next: string[]) {
    if (next.length > maxWords) return say(t('Remove a saved word first.', 'Retirez d’abord un mot.'))
    if (!failed && saveWords(key, next, raw)) {
      // Removing the last entry can unmount the focused summary or button.
      // Keep keyboard focus inside the review before the list changes.
      root.current?.focus({ preventScroll: true })
      say('')
    } else { say(t('Could not save words on this device.', 'Enregistrement impossible sur cet appareil.')) }
  }
  useLayoutEffect(() => {
    root.current?.focus({ preventScroll: true })
  }, [])
  const start = word && Math.max(saved.value.lastIndexOf('\n', word.from) + 1, word.from - 40)
  const end = word && saved.value.slice(word.to, word.to + 40).split('\n')[0]
  return <section role="dialog" aria-label={t('Spelling','Orthographe')} tabIndex={-1} ref={root}
    onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}>
    <div className="vs-spelling-title">
      <SpellCheck size={17}/><strong>{t('Spelling','Orthographe')}</strong>
      <select data-access="action.spelling.dictionary_language" aria-label={t('Dictionary language','Langue du dictionnaire')} value={locale}
        onChange={e => change(e.target.value as Language)}>
        <option value="en">English</option><option value="fr">Français</option>
      </select>
      <button type="button" aria-label={t('Close spelling','Fermer le correcteur')} onClick={close}><X size={15}/></button>
    </div>
    <div className="vs-spelling-body" aria-live="polite">
      {notice && <p role="alert">{notice}</p>}
      {!book ? !notice && <p>{t('Opening dictionary…','Ouverture du dictionnaire…')}</p> : !word ?
        <p>{t('No spelling issues found in this paragraph.','Aucune faute détectée dans ce paragraphe.')}</p> :
        <>
          <small>{t('Current paragraph','Paragraphe actif')} · {words.length} {t('to review','à vérifier')}</small>
          <p lang={locale}>{saved.value.slice(start, word.from)}<mark>{word.text}</mark>{end}</p>
          <div className="vs-spelling-suggestions">
            {choices.map(x => <button type="button" key={x} onClick={() => {
              if (!correct(field, saved, word, x)) say(t('Check the text and length, then try again.',
                'Vérifiez le texte et sa longueur, puis réessayez.'))
            }}>{x}</button>)}
            {!choices.length && <small>{t('No suggestions','Aucune suggestion')}</small>}
          </div>
          <div className="vs-spelling-choices">
            <button data-access="action.spelling.ignore_once" type="button" onClick={() => {root.current?.focus({preventScroll:true}); skip([...ignored, word.from])}}>{t('Ignore once','Ignorer une fois')}</button>
            <button data-access="action.spelling.remember_in_workspace" type="button" onClick={() => update([...extra, word.key])}>
              {t('Remember in workspace','Retenir dans cet espace')}</button>
          </div>
        </>}
    </div>
    {issue&&<div className="vs-spelling-body vs-grammar" lang={locale}>
      <small>{issue.category==='inflection'?t('Word form','Flexion'):t('Grammar','Grammaire')}</small>
      <p>{issue.explanation}</p>
      <div className="vs-spelling-suggestions">
        <button type="button" onClick={()=>{
          if(!correct(field,saved,{...issue,text:issue.original,key:issue.original},issue.suggestion))
            say(t('Text changed. Check again.', 'Le texte a changé. Vérifiez-le à nouveau.'))
        }}>{issue.original} → {issue.suggestion}</button>
        <button type="button" onClick={()=>{root.current?.focus({preventScroll:true});pass([...passed,issue.from])}}>
          {t('Keep original','Conserver')}</button>
      </div>
    </div>}
    {!!extra.length && <details>
      <summary data-access="action.spelling.saved_words"><BookOpen size={13}/>{t('Saved words','Mots retenus')} · {extra.length}</summary>
      <div>{extra.map(w => <button type="button" key={w} aria-label={t('Forget ','Oublier ')+w}
        onClick={() => update(extra.filter(v => v !== w))}>{w}<X size={12}/></button>)}</div>
    </details>}
    <div className="vs-spelling-foot"><span>{t('Offline','Hors ligne')}</span>
      <a href="/spelling/notices.txt" download="Verso-dictionaries.txt">{t('Dictionary licences','Licences')}</a>
      <a href="/spelling/sources.zip" download="Verso-dictionaries.zip">Sources</a>
    </div>
  </section>
}
