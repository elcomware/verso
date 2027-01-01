import { useEffect, useState, type PointerEvent } from 'react'
import './paintField.css'

function fromHex(hex: string) {
  const [r,g,b] = [1,3,5].map(i => parseInt(hex.slice(i, i+2),16)/255)
  const v = Math.max(r,g,b), d = v - Math.min(r,g,b)
  const angle = !d ? 0 : v===r ? (g-b)/d : v===g ? 2+(b-r)/d : 4+(r-g)/d
  return { h: (angle*60+360)%360, s: v ? d/v : 0, v }
}
function hexOf({h,s,v}: ReturnType<typeof fromHex>) {
  return '#' + [5,3,1].map(n => {
    const k = (n+h/60)%6
    const channel = v * (1 - s*Math.max(0,Math.min(k,4-k,1)))
    return Math.round(channel*255).toString(16).padStart(2,'0')
  }).join('').toUpperCase()
}

// A single confirmation makes a drag one undo step, including in WebViews
// where the platform colour chooser only shows preset swatches.
export function ColourSpectrum({ name, value, apply, fr, initiallyOpen=false, compact=false }: {
  initiallyOpen?: boolean; compact?:boolean
  name: string; value?: string; apply: (hex:string)=>void; fr:boolean
}) {
  const [hsv,set] = useState(() => fromHex(value || '#237B64'))
  useEffect(() => set(fromHex(value || '#237B64')), [value])
  const t = (en:string, french:string) => fr ? french : en
  const label = t('Custom colour', 'Couleur personnalisée')
  function point(e:PointerEvent<HTMLDivElement>) {
    const el=e.currentTarget
    if (e.type==='pointerdown') el.setPointerCapture(e.pointerId)
    if (!el.hasPointerCapture(e.pointerId)) return
    const {left,top,width,height}=el.getBoundingClientRect()
    const clamp=(n:number)=>Math.max(0,Math.min(n,1))
    set({...hsv,s:clamp((e.clientX-left)/width),v:1-clamp((e.clientY-top)/height)})
  }
  const hex = hexOf(hsv)
  function slider(k:'h'|'s'|'v',i:number) {
    const title=[t('Hue','Teinte'),'Saturation',t('Brightness','Luminosité')][i]
    const factor=i===0?1:100, val=Math.round(hsv[k]*factor)
    return <label key={k}>{title}
      <input type="range" min={0} max={i===0?360:100} aria-label={name+' · '+title} value={val}
        className={compact&&k==='h'?'ss-spectrum-hue':undefined}
        onKeyDown={e => e.stopPropagation()}
        onChange={e=>set({...hsv,[k]:Number(e.target.value)/factor})} />
      <output>{val}{i===0?'°':'%'}</output>
    </label>
  }
  return <details className={'ss-spectrum'+(compact?' ss-spectrum-compact':'')} open={initiallyOpen} onToggle={e => {
    if(e.target===e.currentTarget&&e.currentTarget.open) set(fromHex(value || '#237B64'))
  }}>
    <summary aria-label={label+' · '+name}>{label}</summary>
    <div className="ss-spectrum-plane" aria-hidden="true" onPointerDown={point} onPointerMove={point}
      style={{backgroundColor:'hsl('+hsv.h+' 100% 50%)'}}>
      <i style={{left:hsv.s*100+'%',top:(1-hsv.v)*100+'%',background:hex}}/>
    </div>
    {slider('h',0)}
    {compact?<details className="ss-spectrum-precision">
      <summary>{t('Precise adjustments','Réglages précis')}</summary>
      {slider('s',1)}{slider('v',2)}
    </details>:<>{slider('s',1)}{slider('v',2)}</>}
    <button className="ss-spectrum-apply" type="button" onClick={e=>{
      const parent=e.currentTarget.closest('details')
      apply(hex)
      if(parent) parent.open=false
    }}><i style={{background:hex}}/>{t('Use','Utiliser')} {hex}</button>
  </details>
}
