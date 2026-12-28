import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import './stepControl.css'

type Props = {
  name: string
  min: number
  max: number
  value: number
  step?: number
  change: (value: number) => void
  children: ReactNode
}

export function StepControl({ name, min, max, value, step = 1, change, children }: Props) {
  const button = (up: boolean) => {
    const label = (up ? 'Increase ' : 'Decrease ') + name.toLowerCase()
    const Icon = up ? Plus : Minus
    return (
      <button
        type="button"
        aria-label={label}
        title={label + ' · Shift for 10 steps'}
        disabled={!Number.isFinite(value) || (up ? value >= max : value <= min)}
        onClick={(e) => {
          const delta = step * (up ? 1 : -1) * (e.shiftKey ? 10 : 1)
          change(Math.max(min, Math.min(max, Number((value + delta).toFixed(4)))))
        }}
      >
        <Icon />
      </button>
    )
  }
  return (
    <div className="value-step">
      {button(false)}
      {children}
      {button(true)}
    </div>
  )
}
