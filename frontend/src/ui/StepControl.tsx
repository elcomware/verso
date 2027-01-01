import type { ReactNode } from 'react'
import {RepeatStepButton} from './RepeatStepButton'
import {stepValue} from './stepValue'
import './numericStep.css'
import './stepControl.css'

type Props = {
  name: string
  fr?: boolean
  min: number
  max: number
  value: number
  step?: number
  change: (value: number) => void
  children: ReactNode
}

export function StepControl({ name, fr = false, min, max, value, step = 1, change, children }: Props) {
  const button = (up: boolean) => {
    const label = fr
      ? (up ? 'Augmenter · ' : 'Diminuer · ') + name
      : (up ? 'Increase ' : 'Decrease ') + name.toLowerCase()
    return <RepeatStepButton up={up} label={label} title={label+(fr?' · Maj pour 10 pas':' · Shift for 10 steps')}
      disabled={!Number.isFinite(value)||(up?value>=max:value<=min)} step={fast=>{
        const next=stepValue(value,up?1:-1,step,min,max,fast)
        if(next===value)return false
        change(next)
        return true
      }}/>
  }
  return (
    <div className="value-step">
      {children}
      <span className="numeric-step-stack">
        {button(true)}
        {button(false)}
      </span>
    </div>
  )
}
