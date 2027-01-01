import { useEffect, useState } from 'react'
import { Check, Eraser } from 'lucide-react'
import { localNamespace } from '../adapters/platform'
import { ColourSpectrum } from './ColourSpectrum'
import { usePolicy } from '../app/Policy'
import './paintField.css'

function kitSwatches() {
  try {
    const kit = JSON.parse(localStorage.getItem('studio-brand-palette-v1-' + localNamespace()) || 'null')
    return (kit?.colors || []).map((s:{hex:string})=>s.hex).filter((c:unknown)=>typeof c==='string' && valid.test(c)).slice(0,16) as string[]
  } catch { return [] }
}

const recentKey = () => localNamespace() + '.recent-paints'
const valid = /^#[a-f0-9]{6}$/i
function readRecent(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(recentKey()) || '[]')
    if (Array.isArray(values))
      return values.filter((c) => typeof c === 'string' && valid.test(c)).slice(0, 7)
  } catch {}
  return []
}
export function PaintField({
  name,
  value,
  change,
  clear,
  palette = [],
  expandSpectrum = false,
  compactSpectrum = false,
}: {
  name: string
  value?: string
  change: (hex: string) => void
  clear?: () => void
  palette?: string[]
  expandSpectrum?: boolean
  compactSpectrum?: boolean
}) {
  const {fr} = usePolicy()
  const [brand, updateBrand] = useState(kitSwatches)
  const [text, setText] = useState(value?.toUpperCase() ?? '')
  const [recent, setRecent] = useState(readRecent)
  useEffect(() => setText(value?.toUpperCase() ?? ''), [value])
  useEffect(() => {
    const update = () => { setRecent(readRecent()); updateBrand(kitSwatches()) }
    window.addEventListener('studio:paints', update)
    return () => window.removeEventListener('studio:paints', update)
  }, [])
  const hex = text.startsWith('#') ? text : '#' + text
  function apply(col: string) {
    if (!valid.test(col)) return
    const clean = col.toUpperCase()
    change(clean)
    setText(clean)
    const list = [clean, ...readRecent().filter((c) => c !== clean)].slice(0, 7)
    try {
      localStorage.setItem(recentKey(), JSON.stringify(list))
      window.dispatchEvent(new Event('studio:paints'))
    } catch {
      setRecent(list)
    }
  }
  const colours = Array.from(
    new Set(
      [...palette, ...brand, ...recent, '#202226', '#FFFFFF', '#F3EDE1', '#B85237', '#254964', '#277069'].map(
        (c) => c.toUpperCase(),
      ),
    ),
  ).slice(0, Math.max(7, new Set([...palette, ...brand, ...recent].map(c => c.toUpperCase())).size))
  return (
    <div className="paint-field" role="group" aria-label={name + ' controls'}>
      <span>{name}</span>
      <div className="paint-entry">
        <label
          title={(fr ? 'Choisir · ' : 'Choose ') + name.toLowerCase()}
          className={'paint-chip' + (!value ? ' clear' : '')}
          style={{ backgroundColor: value }}
        >
          <input
            aria-label={name}
            type="color"
            value={value || '#ffffff'}
            onChange={(e) => apply(e.target.value)}
          />
        </label>
        <input
          type="text"
          aria-label={name + ' hex'}
          value={text}
          placeholder={clear ? (fr ? 'Aucune' : 'None') : '#RRGGBB'}
          spellCheck={false}
          maxLength={7}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              apply(hex)
            }
          }}
          aria-invalid={!!text && !valid.test(hex)}
          onChange={(e) => setText(e.target.value.trim().toUpperCase())}
        />
        <button
          type="button"
          aria-label={(fr ? 'Appliquer · ' : 'Apply ') + name.toLowerCase()}
          title={fr ? 'Appliquer la couleur' : 'Apply colour'}
          disabled={!valid.test(hex)}
          onClick={() => apply(hex)}
        >
          <Check size={16} />
        </button>
        {clear && (
          <button
            type="button"
            aria-label={(fr ? 'Effacer · ' : 'Clear ') + name.toLowerCase()}
            title={fr ? 'Effacer la couleur' : 'Clear colour'}
            onClick={clear}
            disabled={!value}
          >
            <Eraser size={16} />
          </button>
        )}
      </div>
      <ColourSpectrum compact={compactSpectrum} initiallyOpen={expandSpectrum} name={name} fr={fr} value={value} apply={apply}/>
      <div className="paint-palette">
        {colours.map((c) => (
          <button
            type="button" key={c}
            aria-label={name + ' ' + c}
            title={c}
            aria-pressed={c === value?.toUpperCase()}
            style={{ backgroundColor: c }}
            onClick={() => apply(c)}
          />
        ))}
      </div>
    </div>
  )
}
