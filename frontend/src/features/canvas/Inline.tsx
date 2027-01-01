import { useLayoutEffect, useRef } from 'react'
import { contrast } from '../brand/brand'
import { listBreak } from '../editor/writingBlocks'
import { renderFace } from '../typography/localFonts'
import type { Item } from '../rendering/scene'
import { richCSS } from '../typography/richStyle'
import { outlineCSS } from '../typography/textOutline'
import { inkAt, type Field } from '../layers/layers'
import type { Locale } from '../projects/model'

export type RangePair = [number, number]

export function emptyTextPrompt(field: Field | undefined, fr: boolean) {
  switch (field) {
    case 'title': return fr ? 'Ajouter un titre' : 'Add a headline'
    case 'label': return fr ? 'Ajouter un surtitre' : 'Add a short label'
    case 'body': return fr ? 'Ajouter un texte' : 'Add supporting text'
    case 'footer': return fr ? 'Ajouter un pied de page' : 'Add a footer'
    default: return fr ? 'Ajouter du texte' : 'Add text'
  }
}

function offsets(el: HTMLElement): RangePair | undefined {
  const s = getSelection()
  if (!s?.rangeCount || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return
  const range = s.getRangeAt(0),
    prefix = range.cloneRange()
  prefix.selectNodeContents(el)
  prefix.setEnd(range.startContainer, range.startOffset)
  const start = prefix.toString().length
  return [start, start + range.toString().length]
}

function restore(el: HTMLElement, [start, end]: RangePair) {
  const selection = getSelection()
  if (!selection) return
  const tree = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const r = document.createRange()
  let remaining = 0
  for (let node = tree.nextNode(); node; node = tree.nextNode()) {
    const stop = remaining + (node.textContent?.length ?? 0)
    if (start >= remaining && start <= stop) r.setStart(node, start - remaining)
    if (end <= stop) {
      r.setEnd(node, Math.max(0, end - remaining))
      selection.removeAllRanges()
      selection.addRange(r)
      return
    }
    remaining = stop
  }
}

interface EditorProps {
  manuscript?: { label:string; placeholder:string; activate:()=>void; locked?:boolean; preserveInk?:boolean }
  item: Pick<Item,'raw'|'l'|'ink'|'bold'|'face'|'size'|'leading'|'tracking'|'align'>
  lang: Locale
  range: RangePair
  setRange: (v: RangePair) => void
  write: (text: string) => void
  cancel: () => void
  finish: () => void
  format: (key: 'bold' | 'italic' | 'underline') => void
}

export function Inline({ manuscript, item, lang, range, setRange, write, cancel, finish, format }: EditorProps) {
  const el = useRef<HTMLDivElement>(null),
    first = useRef(true),
    composing = useRef(false)
  const { l, raw } = item
  const plain = useRef<{ span: HTMLSpanElement; style: string } | null>(null)
  const remember = () => {
    const r = offsets(el.current!)
    if (r && (r[0] !== range[0] || r[1] !== range[1])) setRange(r)
  }
  // Paint only local strings into text nodes. Never insert pasted HTML. Keep
  // selection offsets across React updates and browser IME composition.
  useLayoutEffect(() => {
    const root = el.current!
    if (composing.current) return
    // An ordinary insertion already changed the native text node and caret.
    // Replacing it would reset the selection and force another layout. Reuse
    // only our own, unchanged single-style span. Paste, new lines, rich runs
    // and external changes still take the full reconciliation path.
    const runs = l.runs?.[lang]
    const simple = raw.length > 0 && !runs?.length && !raw.includes('\n')
    const style = simple ? JSON.stringify([inkAt(l, lang, 0), item.ink, item.bold, !!manuscript, l.textOutlineWidth, l.textOutlineInk]) : ''
    const last = plain.current
    if (simple && last && last.style === style && root === document.activeElement &&
        root.childNodes.length === 1 && root.firstChild === last.span &&
        !last.span.childElementCount && last.span.textContent === raw) return
    plain.current = null
    const cursor = first.current
      ? ([0, raw.length] as RangePair)
      : document.activeElement === root && root.textContent === raw
        ? (offsets(root) ?? range)
        : range
    const stops = [0, ...(runs ?? []).flatMap((r) => [r.from, r.to]), raw.length]
    const fragment = document.createDocumentFragment()
    for (let i = 1; i < stops.length; i++) {
      const from = stops[i - 1],
        to = stops[i]
      if (to <= from) continue
      const a = inkAt(l, lang, from),
        span = document.createElement('span')
      span.textContent = raw.slice(from, to)
      Object.assign(span.style, {
        color: a.ink ?? item.ink,
        fontWeight: (a.bold ?? item.bold) ? 700 : 400,
        fontStyle: a.italic ? 'italic' : 'normal',
        textDecoration: 'none',
        ...richCSS(a),
        ...(!manuscript && outlineCSS(l)),
      })
      if (manuscript && !manuscript.preserveInk) {
        // Ink meant for a black poster may disappear on a light writing sheet.
        // Show the actual colour wherever readable and keep the layer intact.
        if (a.highlight) {
          span.style.color = a.ink && contrast(a.ink,a.highlight)>=4.5 ? a.ink :
            contrast('#000000',a.highlight)>=4.5 ? '#000000' : '#ffffff'
        } else if (a.ink) {
          span.style.setProperty('--draft-day',contrast(a.ink,'#f7f1e1')>=4.5?a.ink:'var(--ei)')
          span.style.setProperty('--draft-night',contrast(a.ink,'#263c45')>=4.5?a.ink:'var(--ei)')
          span.style.color='var(--draft-ink)'
        } else span.style.color='inherit'
      }
      if (simple) plain.current = { span, style }
      fragment.appendChild(span)
    }
    // Chromium needs a final empty line box for a caret after a trailing LF.
    // The break has no text content and never enters the saved copy.
    if (raw.endsWith('\n')) {
      const tail = document.createElement('br')
      tail.dataset.caret = 'true'
      fragment.appendChild(tail)
    }
    root.replaceChildren(fragment)
    if (manuscript) {
      first.current = false
      if (root === document.activeElement) restore(root,cursor)
      return
    }
    if (first.current) {
      root.focus({ preventScroll: true })
      first.current = false
      setRange(cursor)
    }
    if (document.activeElement === document.body) root.focus({ preventScroll: true })
    restore(root, cursor)
  }, [l, raw, lang, item.ink, item.bold])
  function commit() {
    const root = el.current!
    // Reading innerText forces layout. Only browser-inserted line boxes
    // need it. Our trailing caret break intentionally contributes no text.
    const nativeLines = root.querySelector('br:not([data-caret]),div,p') && !root.querySelector('br[data-caret]')
    const text = nativeLines ? root.innerText : root.textContent ?? ''
    const value = (nativeLines && text === '\n' ? '' : text)
      .replaceAll('\u00a0', ' ')
      .slice(0, 4000)
    remember()
    if (value !== raw) write(value)
  }
  function leave(commitEdit: boolean) {
    // Return to this layer before unmounting the editable element, so that
    // the next Tab or Enter continues from the same point on the canvas.
    el.current?.parentElement?.focus({ preventScroll: true })
    if (commitEdit) finish()
    else cancel()
  }
  function insert(txt: string, continuation = false) {
    let [from, to] = offsets(el.current!) ?? range
    if (continuation && from === to) {
      const edit = listBreak(raw, from)
      if (edit) {
        from = edit.from
        txt = edit.text
      }
    }
    const s = raw.slice(0, from) + txt + raw.slice(to)
    const cursor = Math.min(from + txt.length, 4000)
    el.current!.textContent = s.slice(0, 4000)
    restore(el.current!, [cursor, cursor])
    setRange([cursor, cursor])
    write(s.slice(0, 4000))
  }
  return (
    <div
      ref={el}
      className={manuscript?"sv-copy":"direct-copy"}
      data-placeholder={manuscript?.placeholder}
      onFocus={manuscript?.activate}
      role="textbox"
      aria-multiline="true"
      aria-label={manuscript?.label ?? ('Edit ' + (l.name ?? 'text') + ' on canvas')}
      contentEditable={manuscript?.locked?false:'plaintext-only'}
      aria-readonly={manuscript?.locked||undefined}
      spellCheck
      style={manuscript ? {textAlign:item.align,fontFamily:l.face?renderFace(l.face):undefined,
        // Keep poster type legible at manuscript scale, even for a 400 px headline.
        backgroundColor:manuscript.preserveInk?l.textBackground:undefined,
        color:manuscript.preserveInk?l.ink:undefined,
        fontSize:l.size ? Math.max(14, Math.min(36, l.size * .46)) : undefined,
        lineHeight:l.leading,letterSpacing:l.tracking ? l.tracking*.46+'px' : undefined} : {
        boxSizing:'border-box',
        padding:l.padding?[l.padding.top,l.padding.right,l.padding.bottom,l.padding.left].map(v=>v*100+'%').join(' '):undefined,
        fontFamily: renderFace(item.face),
        fontSize: item.size + 'px',
        lineHeight: item.leading,
        letterSpacing: item.tracking + 'px',
        textAlign: item.align,
        backgroundColor: l.textBackground,
        color: item.ink,
        caretColor: item.ink,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={remember}
      onKeyUp={remember}
      onSelect={remember}
      onInput={() => {
        if (!composing.current) commit()
      }}
      onPaste={(e) => {
        e.preventDefault()
        if(!manuscript?.locked) insert(e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n'))
      }}
      onCompositionStart={() => (composing.current = true)}
      onCompositionEnd={() => {
        composing.current = false
        commit()
      }}
      onKeyDown={(e) => {
        if (composing.current || manuscript?.locked) return
        const key = e.key.toLowerCase()
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          leave(false)
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          if (e.ctrlKey || e.metaKey) leave(true)
          else insert('\n', !!manuscript && !e.shiftKey)
        }
        if ((e.ctrlKey || e.metaKey) && ['b', 'i', 'u'].includes(key)) {
          e.preventDefault()
          format(key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'underline')
        }
      }}
    />
  )
}
