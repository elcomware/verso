import { useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import {
  ArrowDown, ArrowUp, Bold, Copy, GripVertical, Image as ImageIcon,
  Italic, Link2, Plus, Trash2,
} from 'lucide-react'
import {
  articleKinds, articleLimit, articleLines, articleSpans, articleURL, makeBlock, moveBlock,
  type Block,
} from './articleText.ts'
import './articleBody.css'

type Props = {
  blocks: Block[]
  onChange: (blocks: Block[]) => void
  fr: boolean
  readOnly?: boolean
}

const labels = {
  paragraph: ['Paragraph', 'Paragraphe'],
  h2: ['Heading', 'Titre'],
  h3: ['Subheading', 'Sous-titre'],
  list: ['List', 'Liste'],
  quote: ['Quote', 'Citation'],
  image: ['Image', 'Image'],
  button: ['Button', 'Bouton'],
}

function Kinds({ fr }: { fr: boolean }) {
  return articleKinds.map((kind) => (
    <option key={kind} value={kind}>{labels[kind][fr ? 1 : 0]}</option>
  ))
}

function Inline({ value }: { value: string }) {
  return articleSpans(value).map(({ kind, text, url }, i) => {
    if (kind === 'bold') return <strong key={i}>{text}</strong>
    if (kind === 'italic') return <em key={i}>{text}</em>
    if (kind === 'link') return <span className="ab-inline-link" title={url} key={i}>{text}</span>
    return text
  })
}

// Read-only layout uses the same text tokens as the CMS export. It never
// follows a link or discloses that the user is viewing a particular image.
function Preview({ block, fr }: { block: Block; fr: boolean }) {
  const value = block.text.trim()
  const text = <Inline value={value} />
  const url = block.url?.trim()
  if (!value && block.kind !== 'image') return null
  switch (block.kind) {
    case 'h2': return <h2>{text}</h2>
    case 'h3': return <h3>{text}</h3>
    case 'paragraph': return <p>{text}</p>
    case 'quote': return <blockquote><p>{text}</p></blockquote>
    case 'list':
      return (
        <ul>
          {articleLines(value).map((line, index) => <li key={index}><Inline value={line} /></li>)}
        </ul>
      )
    case 'button':
      return (
        <div className="ab-cta">
          <span>{value}</span>
          {articleURL(url) && <small>{url}</small>}
        </div>
      )
    case 'image':
      return (
        <figure>
          <div>
            <ImageIcon size={24} aria-hidden />
            <strong>{block.alt || 'Image'}</strong>
            <small>{fr ? 'Image externe masquée dans l’aperçu' : 'External image hidden in preview'}</small>
            {articleURL(url) && <small>{url}</small>}
          </div>
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      )
  }
}

type Mark = 'bold' | 'italic' | 'link'
type Pending = { start: number; end: number; label: string; url: string }

function Content({
  block, fr, index, patch,
}: {
  block: Block
  fr: boolean
  index: number
  patch: (changes: Partial<Block>) => void
}) {
  const t = (en: string, french: string) => fr ? french : en
  const number = ' ' + (index + 1)
  const field = useRef<HTMLTextAreaElement>(null)
  const [pending, edit] = useState<Pending>()
  const [error, warn] = useState('')
  const { kind, text } = block
  const isHeading = kind === 'h2' || kind === 'h3'
  const badURL = t('Enter a public HTTPS address.', 'Saisissez une adresse HTTPS publique.')

  useLayoutEffect(() => {
    const box = field.current
    if (!box) return
    const fit = () => {
      box.style.height = 'auto'
      box.style.height = (box.scrollHeight + 2) + 'px'
    }
    fit()
    let width = box.clientWidth
    const observer = new ResizeObserver(() => {
      if (width !== box.clientWidth) {
        width = box.clientWidth
        fit()
      }
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [text, kind])

  function insert(start: number, end: number, value: string, offset: number, length = 0) {
    const updated = text.slice(0, start) + value + text.slice(end)
    if (Array.from(updated).length > 16000) {
      warn(t('Use a shorter block before formatting.', 'Raccourcissez ce bloc avant la mise en forme.'))
      return
    }
    warn('')
    edit(undefined)
    patch({ text: updated })
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(start + offset, start + offset + length)
    })
  }

  function mark(action: Mark) {
    const box = field.current
    if (!box) return
    const { selectionStart: start, selectionEnd: end } = box
    const selected = text.slice(start, end)
    warn('')
    if (action === 'link') {
      edit({ start, end, label: selected.replace(/\s+/g, ' '), url: '' })
      return
    }
    const marker = action === 'bold' ? '**' : '*'
    const example = action === 'bold' ? t('bold text', 'texte en gras') : t('italic text', 'texte en italique')
    const chosen = selected || example
    const n = marker.length
    if (selected && start >= n && text.slice(start - n, start) === marker && text.slice(end, end + n) === marker) {
      insert(start - n, end + n, selected, 0, selected.length)
      return
    }
    if (!chosen.trim()) return
    const wrapped = chosen.split('\n').map((line) => line ? marker + line + marker : '').join('\n')
    insert(start, end, wrapped, n, wrapped.length - n * 2)
  }
  function addLink() {
    if (!pending) return
    const label = pending.label.trim()
    if (!label || /[\[\]\n]/.test(label)) {
      warn(t('Use link text without square brackets.', 'Saisissez un texte de lien sans crochets.'))
      return
    }
    if (!articleURL(pending.url)) {
      warn(badURL)
      return
    }
    const url = pending.url.trim().replaceAll('(', '%28').replaceAll(')', '%29')
    if (!articleURL(url)) {
      warn(badURL)
      return
    }
    const value = '[' + label + '](' + url + ')'
    insert(pending.start, pending.end, value, value.length)
  }

  if (kind === 'image' || kind === 'button') {
    const image = kind === 'image'
    const linkLabel = image ? t('Image URL', 'URL de l’image') : t('Button URL', 'URL du bouton')
    const invalid = !!block.url && !articleURL(block.url)
    return (
      <div className="ab-fields">
        {!image && (
          <label>
            {t('Button text', 'Texte du bouton')}
            <input aria-label={t('Button text', 'Texte du bouton') + number} type="text" value={text}
              onChange={(e) => patch({ text: e.currentTarget.value })} />
          </label>
        )}
        <label>
          {linkLabel}
          <input type="url" aria-label={linkLabel + number} placeholder="https://" spellCheck={false}
            value={block.url || ''} aria-invalid={invalid} onChange={(e) => patch({ url: e.currentTarget.value })} />
          {invalid && <small className="ab-note">{badURL}</small>}
        </label>
        {image && (
          <>
            <small className="ab-url-help">{t(
              'Upload an image to your site’s media library and paste its public URL here.',
              'Déposez l’image dans la médiathèque de votre site, puis collez son URL publique ici.',
            )}</small>
            <label>
              {t('Alternative text', 'Texte alternatif')}
              <input type="text" aria-label={t('Alternative text', 'Texte alternatif') + number}
                value={block.alt || ''} onChange={(e) => patch({ alt: e.currentTarget.value })} />
            </label>
            <label>
              {t('Caption (optional)', 'Légende (facultative)')}
              <input type="text" aria-label={t('Caption', 'Légende') + number}
                value={block.caption || ''} onChange={(e) => patch({ caption: e.currentTarget.value })} />
            </label>
          </>
        )}
      </div>
    )
  }
  return (
    <>
      <textarea
        className="ab-text"
        ref={field}
        rows={isHeading ? 1 : 2}
        aria-label={labels[kind][fr ? 1 : 0] + number}
        value={text}
        placeholder={
          kind === 'list' ? t('One item per line', 'Un élément par ligne')
          : kind === 'quote' ? t('Enter the quotation', 'Saisissez la citation')
          : isHeading ? t('Write a heading', 'Ajoutez un titre')
          : t('Start writing…', 'Commencez à écrire…')
        }
        onChange={(e) => {
          edit(undefined)
          warn('')
          patch({ text: e.currentTarget.value })
        }}
        onKeyDown={(e) => {
          if (!(e.ctrlKey || e.metaKey) || e.altKey || e.nativeEvent.isComposing) return
          const k = e.key.toLowerCase()
          if (!['b', 'i', 'k'].includes(k)) return
          e.preventDefault()
          e.stopPropagation()
          mark(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'link')
        }}
      />
      <div className="ab-format" role="group" aria-label={t('Formatting', 'Mise en forme') + number}>
        {([
          ['bold', t('Bold', 'Gras'), Bold],
          ['italic', t('Italic', 'Italique'), Italic],
          ['link', t('Link', 'Lien'), Link2],
        ] as const).map(([key, label, Icon]) => (
          <button key={key} className="ab-icon" title={label} aria-label={label} type="button"
            onMouseDown={(e) => e.preventDefault()} onClick={() => mark(key)}>
            <Icon aria-hidden />
          </button>
        ))}
        {kind === 'list' && <small>{t('One item per line', 'Un élément par ligne')}</small>}
      </div>
      {pending && (
        <div className="ab-fields ab-link" onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Enter') addLink()
            else {
              edit(undefined)
              warn('')
              field.current?.focus()
            }
          }
        }}>
          <label>
            {t('Link text', 'Texte du lien')}
            <input type="text" autoFocus={!pending.label} value={pending.label}
              onChange={(e) => edit({ ...pending, label: e.currentTarget.value })} />
          </label>
          <label>
            {t('Link address', 'Adresse du lien')}
            <input type="url" autoFocus={!!pending.label} value={pending.url} placeholder="https://" spellCheck={false}
              onChange={(e) => edit({ ...pending, url: e.currentTarget.value })} />
          </label>
          <div className="ab-row">
            <button type="button" className="sb small" onClick={() => {
              edit(undefined)
              warn('')
              field.current?.focus()
            }}>{t('Cancel', 'Annuler')}</button>
            <button type="button" className="sb small dark" onClick={addLink}>
              {t('Insert link', 'Insérer le lien')}
            </button>
          </div>
        </div>
      )}
      {error && <small className="ab-note" role="alert">{error}</small>}
    </>
  )
}

export function ArticleBody({ blocks, onChange, fr, readOnly }: Props) {
  const t = (en: string, french: string) => fr ? french : en
  const [kind, choose] = useState<Block['kind']>('paragraph')
  const [removal, ask] = useState('')
  const [notice, say] = useState('')
  const [over, hover] = useState('')
  const drag = useRef('')
  const editor = useRef<HTMLDivElement>(null)
  const full = blocks.length >= articleLimit

  if (readOnly) return (
    <div className="ab-preview" lang={fr ? 'fr' : 'en'}>
      {blocks.map((block) => <Preview key={block.id} block={block} fr={fr} />)}
    </div>
  )

  function patch(block: Block, changes: Partial<Block>) {
    ask('')
    say('')
    onChange(blocks.map((b) => b.id === block.id ? { ...b, ...changes } : b))
  }
  function focusAt(index: number, startWriting: boolean) {
    requestAnimationFrame(() => {
      const row = editor.current?.querySelectorAll<HTMLElement>('.ab-block')[index]
      const target = row?.querySelector<HTMLElement>(startWriting ? 'textarea, input' : '.ab-type')
        ?? editor.current?.querySelector<HTMLElement>('.ab-add select')
      target?.focus()
    })
  }
  function add(index: number, source?: Block) {
    if (full) return
    const draft = makeBlock(source?.kind || kind)
    const next = [...blocks]
    next.splice(index, 0, source ? { ...source, id: draft.id } : draft)
    onChange(next)
    ask('')
    say(t('Added block ', 'Bloc ajouté en position ') + (index + 1))
    focusAt(index, true)
  }
  function remove(index: number) {
    const next = blocks.filter((_, i) => i !== index)
    ask('')
    say(t('Block removed.', 'Bloc supprimé.'))
    onChange(next)
    focusAt(Math.min(index, next.length - 1), false)
  }
  function move(from: number, to: number) {
    const next = moveBlock(blocks, from, to)
    if (next === blocks) return
    ask('')
    onChange(next)
    say(t('Moved to position ', 'Bloc déplacé en position ') + (to + 1))
    focusAt(to, false)
  }
  function drop(e: DragEvent<HTMLDivElement>, index: number) {
    if (!drag.current) return
    e.preventDefault()
    e.stopPropagation()
    const from = blocks.findIndex((b) => b.id === drag.current)
    drag.current = ''
    hover('')
    move(from, index)
  }

  return (
    <div className="ab-editor" lang={fr ? 'fr' : 'en'} ref={editor}>
      <div className="ab-announcement" role="status">{notice}</div>
      {blocks.map((block, index) => {
        const n = index + 1
        const label = t('Block ', 'Bloc ') + n
        const deleting = block.id === removal
        const dragLabel = t('Drag to reorder', 'Glisser pour déplacer')
        const control = (title: string, icon: ReactNode, action: () => void, disabled = false) => (
          <button className="ab-icon" type="button" title={title} aria-label={title}
            onClick={action} disabled={disabled}>{icon}</button>
        )
        return (
          <div
            key={block.id}
            className="ab-block"
            data-kind={block.kind}
            data-over={block.id === over}
            role="group"
            aria-label={label}
            onDragOver={(e) => {
              if (!drag.current) return
              e.preventDefault()
              e.stopPropagation()
              e.dataTransfer.dropEffect = 'move'
              hover(block.id)
            }}
            onDrop={(e) => drop(e, index)}
          >
            <div className="ab-bar">
              <span className="ab-grip" title={dragLabel} draggable aria-hidden
                onDragStart={(e) => {
                  drag.current = block.id
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('application/x-studio-block', block.id)
                  e.stopPropagation()
                }}
                onDragEnd={() => { drag.current = ''; hover('') }}>
                <GripVertical />
              </span>
              <span className="ab-index" aria-hidden>{String(n).padStart(2, '0')}</span>
              <select className="ab-type" value={block.kind}
                aria-label={t('Block type ', 'Type de bloc ') + n}
                onChange={(e) => patch(block, { kind: e.currentTarget.value as Block['kind'] })}>
                <Kinds fr={fr} />
              </select>
              <div className="ab-row">
                {control(t('Move block ' + n + ' up', 'Monter le bloc ' + n), <ArrowUp aria-hidden />,
                  () => move(index, index - 1), index === 0)}
                {control(t('Move block ' + n + ' down', 'Descendre le bloc ' + n), <ArrowDown aria-hidden />,
                  () => move(index, index + 1), index === blocks.length - 1)}
                {control(t('Duplicate block ', 'Dupliquer le bloc ') + n, <Copy aria-hidden />,
                  () => add(index + 1, block), full)}
                {control(t('Remove block ', 'Supprimer le bloc ') + n, <Trash2 aria-hidden />,
                  () => ask(deleting ? '' : block.id))}
              </div>
            </div>
            {deleting && (
              <div className="ab-confirm">
                <span>{t('Remove this block?', 'Supprimer ce bloc ?')}</span>
                <button type="button" className="sb small" onClick={() => ask('')}>
                  {t('Cancel', 'Annuler')}
                </button>
                <button type="button" className="sb small red" onClick={() => remove(index)}>
                  {t('Remove', 'Supprimer')}
                </button>
              </div>
            )}
            <Content key={block.kind} block={block} index={index} fr={fr}
              patch={(changes) => patch(block, changes)} />
          </div>
        )
      })}
      <div className="ab-add">
        <select aria-label={t('New block type', 'Type du nouveau bloc')} value={kind}
          onChange={(e) => choose(e.currentTarget.value as Block['kind'])} disabled={full}>
          <Kinds fr={fr} />
        </select>
        <button type="button" className="sb" disabled={full} onClick={() => add(blocks.length)}>
          <Plus aria-hidden />{t('Add block', 'Ajouter un bloc')}
        </button>
        {full && <small>{t('200 blocks used.', '200 blocs utilisés.')}</small>}
      </div>
    </div>
  )
}
