import { CopyScope } from './CopyScope'
import { useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Plus, Underline } from 'lucide-react'
import { content, mark, revise, stack, update, type Layer } from '../layers'
import { id, type Locale, type Page, type Format } from '../model'
import { Tool } from './CanvasView'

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
  master,
  format,
  page,
  locale,
  apply,
}: {
  master: Page
  format: Format
  page: Page
  locale: Locale
  apply: (next: Partial<Page>, group?: symbol) => void
}) {
  const [selected, select] = useState(() => primary(page, locale)?.id)
  const layers = visibleText(page)
  const layer = layers.find((l) => l.id === selected) ?? primary(page, locale)
  const history = useRef(Symbol())
  const value = layer ? content(page, layer, locale) : ''
  function add() {
    const next: Layer = {
      id: id(),
      kind: 'text',
      name: 'Title',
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
    apply({ layers: [...stack(page), next] })
    select(next.id)
  }
  return (
    <div className="pe-section pm-text">
      <div className="pe-row">
        <b>Scene text</b>
        <span />
        <Tool title="Add text layer" icon={Plus} disabled={stack(page).length >= 64} run={add}>
          Add text
        </Tool>
      </div>
      {layer ? (
        <>
          <select aria-label="Text layer" value={layer.id} onChange={(e) => select(e.target.value)}>
            {layers.map((l, i) => (
              <option key={l.id} value={l.id}>
                {i + 1} · {l.name || 'Text'}
                {l.locked ? ' (locked)' : ''}
              </option>
            ))}
          </select>
          {layer.field && !layer.locked && (
            <CopyScope page={master} format={format} lang={locale} field={layer.field} change={apply} />
          )}
          <textarea
            key={layer.id}
            aria-label="Scene text"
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
            <small>Unlock this layer in Canvas to edit it.</small>
          ) : (
            <>
              <div className="pm-type-tools">
                {(
                  [
                    ['bold', Bold],
                    ['italic', Italic],
                    ['underline', Underline],
                  ] as const
                ).map(([style, icon]) => (
                  <Tool
                    key={style}
                    icon={icon}
                    title={'Toggle ' + style}
                    active={!!layer[style]}
                    run={() =>
                      apply(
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
                    key={align}
                    icon={icon}
                    title={'Align ' + align}
                    active={layer.align === align}
                    run={() => apply(update(page, layer, { align }))}
                  />
                ))}
              </div>
              <small>
                Changes apply to this layer. Use Canvas to adjust its position or style individual words.
              </small>
            </>
          )}
        </>
      ) : (
        <small>Add a text layer to this scene.</small>
      )}
    </div>
  )
}
