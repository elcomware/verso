import { useLayoutEffect, useState, type ReactNode } from 'react'
import { Plus, Minus } from 'lucide-react'

const limit = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function Num({
  text,
  value,
  unit = '',
  min,
  max,
  step = 1,
  change,
  caption,
  read = false,
}: {
  text: string
  value: number
  unit?: string
  min: number
  max: number
  step?: number
  change: (x: number) => void
  caption?: ReactNode
  read?: boolean
}) {
  const initial = String(+value.toFixed(step === 1 ? 0 : 2))
  const [editing, set] = useState<string>()
  const draft = editing ?? initial
  useLayoutEffect(() => set(undefined), [initial])
  const stepper = !read && text !== 'Font size'
  function bump(direction: number, fast = false) {
    const current = draft.trim() && Number.isFinite(+draft) ? Number(draft) : Number(initial)
    const next = limit(Number((current + direction * step * (fast ? 10 : 1)).toFixed(4)), min, max)
    if (next !== Number(initial)) change(next)
    set(undefined)
  }
  const input = (
    <input
      type="number"
      aria-label={text}
      min={min}
      max={max}
      step={step}
      value={draft}
      readOnly={read}
      onChange={(e) => set(e.target.value)}
      onBlur={() => {
        if (!read && draft.trim() && Number.isFinite(+draft)) {
          const next = limit(Number(draft), min, max)
          if (next !== Number(initial)) change(next)
        }
        set(undefined)
      }}
      onKeyDown={(e) => {
        if (read) return
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          set(undefined)
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          bump(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey)
        }
      }}
    />
  )
  if (!stepper)
    return (
      <label className="pe-num">
        {caption || text}
        {input}
        {unit}
      </label>
    )
  const adjust = (up: boolean) => {
    const label = (up ? 'Increase ' : 'Decrease ') + text.toLowerCase()
    const Icon = up ? Plus : Minus
    const n = draft.trim() ? Number(draft) : Number(initial)
    return (
      <button
        type="button"
        className={up ? 'num-plus' : 'num-minus'}
        aria-label={label}
        title={label + ' · Shift for 10 steps'}
        disabled={up ? n >= max : n <= min}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => bump(up ? 1 : -1, e.shiftKey)}
      >
        <Icon />
      </button>
    )
  }
  return (
    <div className="pe-num pe-step" role="group" aria-label={text + ' adjustment'}>
      <label title={text}>
        {caption || text}
        {input}
        <span>{unit}</span>
      </label>
      {adjust(false)}
      {adjust(true)}
    </div>
  )
}
