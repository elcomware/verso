import { usePolicy } from '../../app/Policy'
import { InspectorFold } from '../editor/InspectorFold'
import { FontPicker, useLocalFaces } from '../typography/FontPicker'
import { GlyphHelp } from '../typography/TypeWarning'
import { initials, rangeKey } from '../canvas/rangeKeys'
import { CopyScope } from '../publishing/CopyScope'
import { useMemo, useRef, useState, type RefObject } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Plus, Underline, Type, PenLine, Highlighter } from 'lucide-react'
import { content, inkAt, letterCase, mark, revise, stack, update, type Emphasis, type Layer } from '../layers/layers'
import { id, type Locale, type Page, type Format } from '../projects/model'
import { Tool } from '../canvas/CanvasView'
import { LetterTools } from '../typography/LetterTools'
import { compose } from '../rendering/scene'
import type { LetterCase } from '../typography/richStyle'

function visibleText(page: Page) {
  return stack(page).filter((l) => l.kind === 'text' && !l.hidden)
}
function primary(page: Page, locale: Locale) {
  const text = visibleText(page)
  return (
    text.find((l) => l.field === 'title' && content(page, l, locale).trim()) ??
    text.find((l) => content(page, l, locale).trim()) ??
    text.find((l) => l.field === 'title') ??
    text[0]
  )
}
export function sceneTitle(page: Page, locale: Locale) {
  const layer = primary(page, locale)
  return layer ? content(page, layer, locale) : ''
}

// Edit the same text layers as Canvas so existing styles, translations and
// undo history survive a round trip between the two views.
export function MotionText({
  selected, select, insert, text,
  master,
  format,
  page,
  locale,
  apply,
}: {
  selected: string
  text: RefObject<HTMLTextAreaElement | null>
  select: (id:string)=>void
  insert: (next:Layer)=>boolean
  master: Page
  format: Format
  page: Page
  locale: Locale
  apply: (next: Partial<Page>, group?: symbol) => void
}) {
  const rights=usePolicy()
  const fr=locale==='fr'
  const [count,setCount]=useState(1)
  const layers = visibleText(page)
  const layer = layers.find((l) => l.id === selected) ?? primary(page, locale)
  const history = useRef(Symbol())
  const value = layer ? content(page, layer, locale) : ''
  const [range, remember] = useState<{ id: string; from: number; to: number }>()
  const [warning, warn] = useState('')
  const faces = useLocalFaces()
  const item = useMemo(() => compose(page, format, locale).items.find(it => it.l.id === layer?.id),
    [page, format, locale, layer?.id, faces])
  const selection = range && layer && layer.id === range.id && range.from < range.to && range.to <= value.length
    ? range : undefined
  const style = layer ? inkAt(layer, locale, selection?.from ?? 0) : {}
  const error = locale === 'fr' ? 'Limite de mise en forme atteinte.' : 'This text has reached its formatting limit.'
  function applyWord(props: Emphasis) {
    if (!layer || layer.locked || !value) return
    const next = mark(layer, locale, value.length, selection?.from ?? 0, selection?.to ?? value.length, props)
    if ((next.runs?.[locale]?.length ?? 0) > 256) return warn(error)
    warn('')
    apply(update(page, layer, next))
  }
  function convert(mode: LetterCase) {
    if (!layer || layer.locked || !value) return
    const result = letterCase(page, layer, locale, selection?.from ?? 0, selection?.to ?? 0, mode)
    if (!result) return warn(error)
    warn('')
    apply(result.patch)
    if (selection) {
      remember({ ...selection, to: result.end })
      requestAnimationFrame(() => text.current?.setSelectionRange(selection.from, result.end))
    }
  }
  function add() {
    const next: Layer = {
      id: id(),
      kind: 'text',
      name: fr ? 'Titre' : 'Title',
      en: 'New title',
      fr: 'Nouveau titre',
      x: 0.1,
      y: 0.14,
      w: 0.8,
      h: 0.2,
      size: 68,
      ink: '#ffffff',
      textBackground: '#202124',
      align: 'center',
    }
    if(!insert(next))return
    remember(undefined)
    warn('')
    select(next.id)
    requestAnimationFrame(() => text.current?.select())
  }
  return (
    <>
      <InspectorFold icon={PenLine} title={fr?'Contenu du texte':'Text content'}
        summary={layer?.name} className="pm-edit-text">
        <Tool access="tool.text" title={fr?'Ajouter un calque de texte':'Add text layer'} icon={Plus} disabled={stack(page).length >= 64} run={add}>
          {fr?'Ajouter du texte':'Add text'}
        </Tool>
        {layer ? <>
          <select aria-label={fr?'Calque de texte':'Text layer'} value={layer.id} onChange={(e) => { remember(undefined); warn(''); select(e.target.value) }}>
            {layers.map((l, i) => (
              <option key={l.id} value={l.id}>
                {i + 1} · {l.name || (fr?'Texte':'Text')}
                {l.locked ? (fr?' (verrouillé)':' (locked)') : ''}
              </option>
            ))}
          </select>
          {layer.field && !layer.locked && (
            <CopyScope page={master} format={format} lang={locale} field={layer.field} change={apply} />
          )}
          <textarea
            ref={text}
            key={layer.id}
            onKeyDown={e=>{if(!layer.locked)rangeKey(e,key=>rights.requireAccess('video.'+key)&&(selection
              ? applyWord({[key]:!style[key]})
              : apply(update(page,layer,mark(layer,locale,value.length,0,0,{[key]:!layer[key]})))))}}
            onSelect={e => remember({ id: layer.id, from: e.currentTarget.selectionStart, to: e.currentTarget.selectionEnd })}
            aria-label={fr?'Texte de la scène':'Scene text'}
            value={value}
            readOnly={layer.locked}
            rows={4}
            maxLength={4000}
            onFocus={() => {
              history.current = Symbol()
            }}
            onChange={(e) => apply(revise(page, layer, locale, e.target.value), history.current)}
          />
          {layer.locked ? (
            <small>{fr?'Déverrouillez le calque dans Création pour le modifier.':'Unlock this layer in Design to edit it.'}</small>
          ) : (
            <div className="ss-initials" data-access="video.letter">
              <button type="button" disabled={!value.trim()} onClick={()=>{
                const [from,to]=initials(value,count)
                text.current?.focus({preventScroll:true})
                text.current?.setSelectionRange(from,to)
                remember({id:layer.id,from,to})
              }}>{locale==='fr'?'Sélectionner le début':count===1?'Select first letter':'Select first letters'}</button>
              <input type="number" min={1} max={100} value={count} aria-label={locale==='fr'?'Nombre de caractères':'Initial character count'}
                onChange={e=>setCount(Math.min(100,Math.max(1,Math.floor(+e.target.value))))}/>
              <button type="button" disabled={!selection} onClick={()=>{text.current?.setSelectionRange(0,0);remember(undefined)}}>
                {locale==='fr'?'Annuler':'Reset'}
              </button>
            </div>
          )}
        </> : <small>{fr?'Ajoutez du texte à cette scène.':'Add a text layer to this scene.'}</small>}
      </InspectorFold>
      {layer && !layer.locked && <>
        <InspectorFold icon={Type} title={fr?'Typographie':'Typography'}
          summary={selection ? style.typeface ?? item?.face : item?.face}>
          {item && <>
            <GlyphHelp item={item} change={patch => apply(update(page, layer, patch))} />
            <FontPicker label={locale === 'fr' ? 'Police de la scène' : 'Scene font'} fr={locale === 'fr'}
              value={selection ? style.typeface ?? item.face : item.face}
              onChange={face => selection
                ? applyWord({ typeface: face })
                : apply(update(page, layer, { face }))} />
          </>}
          <div className="pm-type-tools">
            {(
              [
                ['bold', Bold],
                ['italic', Italic],
                ['underline', Underline],
              ] as const
            ).map(([style, icon]) => (
              <Tool
                key={style} access={'video.'+style}
                icon={icon}
                title={fr ? {bold:'Gras', italic:'Italique', underline:'Souligner'}[style] : 'Toggle ' + style}
                active={selection ? !!inkAt(layer, locale, selection.from)[style] : !!layer[style]}
                run={() => selection
                  ? applyWord({ [style]: !inkAt(layer, locale, selection.from)[style] })
                  : apply(
                    update(
                      page,
                      layer,
                      mark(layer, locale, value.length, 0, 0, { [style]: !layer[style] }),
                    ),
                  )
                }
              />
            ))}
            <i className="pe-sep" />
            {(
              [
                ['left', AlignLeft],
                ['center', AlignCenter],
                ['right', AlignRight],
              ] as const
            ).map(([align, icon]) => (
              <Tool
                key={align} access={'video.align.'+align}
                icon={icon}
                title={fr ? {left:'Aligner à gauche', center:'Centrer', right:'Aligner à droite'}[align] : 'Align ' + align}
                active={layer.align === align}
                run={() => apply(update(page, layer, { align }))}
              />
            ))}
          </div>
        </InspectorFold>
        {value && item && <InspectorFold icon={Highlighter} title={fr?'Style des lettres':'Letter styling'}
          summary={selection ? (fr?'Sélection':'Selection') : undefined}>
          <LetterTools style={style} ink={item.ink} selection={!!selection}
            apply={applyWord} convert={convert} fr={locale === 'fr'} />
        </InspectorFold>}
        {warning && <small role="alert">{warning}</small>}
      </>}
    </>
  )
}
