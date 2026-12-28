import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarDays, ChartBar, ChevronRight, Gauge, Hash, ListOrdered, MousePointerClick,
  Quote, UserRound, type LucideIcon,
} from 'lucide-react'
import type { Format, Locale, Page } from '../projects/model'
import { stack, type Layer } from '../layers/layers'
import { Preview } from '../rendering/Preview'
import { Dialog } from '../../ui/UI'
import {
  graphics, graphicDefaults, graphicLayers, graphicLimit, graphicNames, graphicStyle,
  type Graphic, type GraphicStyle,
} from '../catalog/graphicLayers.ts'
import './visualObjects.css'

type Props = {
  page: Page
  format: Format
  lang: Locale
  insert: (layers: Layer[]) => void
}

const icons: Record<Graphic, LucideIcon> = {
  'Progress bar': Gauge,
  'Compare values': ChartBar,
  'Process steps': ListOrdered,
  'Key figure': Hash,
  'Speaker title': UserRound,
  'Event details': CalendarDays,
  'Call to action': MousePointerClick,
  Quote,
}

export function VisualObjects(props: Props) {
  const [selected, show] = useState<Graphic>()
  return (
    <section className="vo-picker" aria-label="Editable graphics">
      <h3>Editable graphics</h3>
      {graphicNames.map((name) => {
        const Icon = icons[name]
        return (
          <button type="button" key={name} title={name} onClick={() => show(name)}>
            <Icon aria-hidden /> {name} <ChevronRight aria-hidden />
          </button>
        )
      })}
      {selected && createPortal(
        <GraphicDialog {...props} name={selected} close={() => show(undefined)} />,
        document.body,
      )}
    </section>
  )
}

function GraphicDialog({ page, format, lang, insert, name, close }: Props & { name: Graphic; close: () => void }) {
  const [values, setValues] = useState(() => graphicDefaults(name, lang))
  const [style, setStyle] = useState(() => graphicStyle(page))
  const [context] = useState(() => document.createElement('canvas').getContext('2d')!)
  const { layers, error, preview } = useMemo(() => {
    try {
      const layers = graphicLayers(name, values, style, format, (text, face, bold) => {
        context.font = (bold ? '700 ' : '400 ') + '100px ' + face
        return context.measureText(text).width / 100
      })
      return {
        layers,
        error: graphicLimit(page, layers.length),
        preview: { ...page, layers: [...stack(page), ...layers] },
      }
    } catch (e) {
      return { layers: [], error: e instanceof Error ? e.message : 'Check your entries.', preview: page }
    }
  }, [name, values, style, format, context, page])
  return (
    <Dialog title={name} close={close} width={842}>
      <form className="vo-form" noValidate onSubmit={(e) => {
        e.preventDefault()
        if (error || !layers.length) return
        insert(layers)
        close()
      }}>
        <div className="vo-body">
          <div className="vo-preview" role="img" aria-label="Live preview">
            <Preview p={preview} format={format} lang={lang} scale={1} />
          </div>
          <div className="vo-settings">
            <div className={'vo-data' + (name === 'Compare values' ? ' vo-compare' : '')}>
              {graphics[name].map((f) => {
                const input = {
                  value: values[f.name],
                  required: true,
                  'aria-label': f.name,
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                    setValues({ ...values, [f.name]: e.target.value }),
                }
                return (
                  <label key={f.name}>
                    {f.name}
                    {f.name === 'Quote'
                      ? <textarea {...input} maxLength={f.length} rows={3} />
                      : f.max !== undefined
                        ? <input {...input} type="number" min={0} max={f.max} step="0.01" inputMode="decimal" />
                        : <input {...input} type="text" maxLength={f.length} />}
                  </label>
                )
              })}
            </div>
            <div className="vo-style">
              <label>
                Position
                <select aria-label="Position" value={style.position} onChange={(e) =>
                  setStyle({ ...style, position: e.target.value as GraphicStyle['position'] })}>
                  <option value="top">Top</option>
                  <option value="middle">Middle</option>
                  <option value="bottom">Bottom</option>
                </select>
              </label>
              <label>
                Theme
                <select aria-label="Theme" value={style.theme} onChange={(e) =>
                  setStyle({ ...style, theme: e.target.value as GraphicStyle['theme'] })}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label>
                Accent
                <input type="color" aria-label="Accent colour" value={style.accent}
                  onChange={(e) => setStyle({ ...style, accent: e.target.value })} />
              </label>
            </div>
            <small>{lang === 'fr' ? 'Redimensionnez le groupe ou modifiez un calque.' : 'Resize the group or edit a single layer.'}</small>
          </div>
        </div>
        <footer>
          {error ? <span role="alert">{error}</span> : <small>{layers.length} layers</small>}
          <button type="button" className="sb" onClick={close}>Cancel</button>
          <button type="submit" className="sb dark" disabled={!!error}>Insert graphic</button>
        </footer>
      </form>
    </Dialog>
  )
}
