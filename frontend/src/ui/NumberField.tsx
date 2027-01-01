import { useLayoutEffect, useState, type ReactNode } from 'react'
import {RepeatStepButton} from './RepeatStepButton'
import {stepValue} from './stepValue'
import {usePolicy} from '../app/Policy'
import './numericStep.css'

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
  stepAccess,
  stepLabels,
  compact=false,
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
  stepAccess?:readonly [string,string]
  stepLabels?:readonly [string,string]
  compact?:boolean
}) {
  const initial = String(+value.toFixed(step === 1 ? 0 : 2))
  const [editing, set] = useState<string>()
  const draft = editing ?? initial
  useLayoutEffect(() => set(undefined), [initial])
  const stepper = !read
  const policy=usePolicy()
  function bump(direction: number, fast = false) {
    const current = draft.trim() && Number.isFinite(+draft) ? Number(draft) : Number(initial)
    const key=stepAccess?.[direction>0?1:0]
    if(key&&!policy.requireAccess(key))return false
    const next=stepValue(current,direction,step,min,max,fast)
    const changed=next!==Number(initial)
    if(changed)change(next)
    set(undefined)
    return changed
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
  const adjust = (up:boolean)=>{
    const label=stepLabels?.[up?1:0]??(up?'Increase ':'Decrease ')+text.toLowerCase()
    const n=draft.trim()&&Number.isFinite(+draft)?Number(draft):Number(initial)
    return <RepeatStepButton up={up} label={label} title={label+' · Shift for 10 steps'} disabled={up?n>=max:n<=min}
      access={stepAccess?.[up?1:0]} step={fast=>bump(up?1:-1,fast)}/>
  }
  return (
    <div className={'pe-num pe-step'+(compact?' pe-step-compact':'')} role="group" aria-label={text + ' adjustment'}>
      <label title={text}>
        {caption || text}
        {input}
        <span>{unit}</span>
      </label>
      <span className="numeric-step-stack">
        {adjust(true)}
        {adjust(false)}
      </span>
    </div>
  )
}
