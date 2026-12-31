import { usePolicy } from '../../app/Policy'
import { StepControl } from '../../ui/StepControl'

export function VideoSlider({
  fr,
  access,
  label,
  n,
  min,
  max,
  step = 1,
  change,
  unit = '',
}: {
  fr: boolean
  access: string
  label: string
  n: number
  min: number
  max: number
  step?: number
  change: (v: number) => void
  unit?: string
}) {
  const rights=usePolicy()
  const set=(value:number)=>{if(rights.requireAccess(access))change(value)}
  return (
    <div className="pm-slider" data-access={access}>
      <span>{label}</span>
      <StepControl fr={fr} name={label} min={min} max={max} value={n} step={step} change={set}>
        <input
          type="range"
          aria-label={label}
          value={n}
          min={min}
          max={max}
          step={step}
          onChange={(e) => set(+e.target.value)}
        />
      </StepControl>
      <output>
        {n}
        {unit}
      </output>
    </div>
  )
}
