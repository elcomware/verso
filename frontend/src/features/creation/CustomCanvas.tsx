import { useId, useState } from 'react'
import { Link2, Unlink2 } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { formats, maxDimension, minDimension, validFormat, type Format, type Preset } from '../projects/formats'
import './customCanvas.css'

export type CanvasChoice = { name:string; format:Format }
const labels: Record<Preset, readonly [string, string]> = {
  portrait: ['Portrait · 4:5', 'Portrait · 4:5'],
  square: ['Square · 1:1', 'Carré · 1:1'],
  story: ['Story · 9:16', 'Story · 9:16'],
  wide: ['Link preview', 'Aperçu du lien'],
  landscape: ['Landscape · 16:9', 'Paysage · 16:9'],
  pin: ['Pin · 2:3', 'Épingle · 2:3'],
  cover: ['Cover', 'Couverture'],
}
const presets = Object.keys(formats) as Preset[]

export function CustomCanvas({fr,create,close}:{
  fr:boolean;create:(choice:CanvasChoice)=>void;close:()=>void
}) {
  const t=(en:string,french:string)=>fr ? french : en
  const hint=useId()
  const [name,rename]=useState(t('Untitled poster','Affiche sans titre'))
  const [size,resize]=useState(()=>formats.portrait.slice(0,2).map(String))
  const [ratio,lock]=useState<number>()
  const preset=presets.find(key=>size.every((v,i)=>v===String(formats[key][i])))
  const format=preset ?? ('custom-'+size.join('x'))
  const valid=validFormat(format)
  const validName=!!name.trim()&&new TextEncoder().encode(name.trim()).length<=400
  const ratioLabel=t('Lock aspect ratio','Verrouiller les proportions')
  function update(i:number,v:string) {
    const next=[...size]
    next[i]=v
    if (ratio && v && Number.isFinite(Number(v))) {
      next[1-i]=String(Math.round(i===0 ? Number(v)/ratio : Number(v)*ratio))
    }
    resize(next)
  }
  return <Dialog width={512} title={t('Custom canvas','Toile personnalisée')}
    close={close} closeLabel={t('Close','Fermer')}>
    <form className="custom-canvas" onSubmit={e=>{
      e.preventDefault()
      if(valid && validName)create({name:name.trim(),format})
    }}>
      <label>{t('Preset','Préréglage')}
        <select value={preset??''} onChange={e=>{
          const key=e.target.value as Preset
          const [w,h]=formats[key]
          resize([String(w),String(h)])
          if (ratio) lock(w/h)
        }}>
          <option disabled value="">{t('Custom','Personnalisé')}</option>
          {presets.map(key=><option value={key} key={key}>{labels[key][fr?1:0]}</option>)}
        </select>
      </label>
      <div className="custom-dimensions">
        {size.map((v,i)=>{
          const label=i===0?t('Width','Largeur'):t('Height','Hauteur')
          return <label key={label}>{label}
            <span>
              <input type="number" min={minDimension} max={maxDimension} inputMode="numeric"
                aria-label={label+' (px)'} aria-invalid={!valid} aria-describedby={valid?undefined:hint}
                value={v} onChange={e=>update(i,e.target.value)} required/>
              <span aria-hidden="true">px</span>
            </span>
          </label>
        })}
        <button type="button" aria-label={ratioLabel} title={ratioLabel}
          disabled={!valid&&!ratio} aria-pressed={!!ratio}
          onClick={()=>lock(ratio?undefined:Number(size[0])/Number(size[1]))}>
          {ratio?<Link2 size={18}/>:<Unlink2 size={18}/>}
        </button>
      </div>
      {!valid&&<small id={hint} role="status">{t(
        `Enter whole pixels from ${minDimension} to ${maxDimension}. Neither side can exceed four times the other.`,
        `Entrez un nombre entier de ${minDimension} à ${maxDimension} px. Un côté ne peut dépasser quatre fois l’autre.`)}</small>}
      <label>{t('Project name','Nom du projet')}
        <input type="text" value={name} aria-invalid={!validName} required maxLength={400}
          onChange={e=>rename(e.target.value)}/>
      </label>
      {!validName&&<small role="status">{name.trim()?t('Shorten the name.','Raccourcissez le nom.'):t('Enter a project name.','Saisissez un nom de projet.')}</small>}
      <footer>
        <button type="button" className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
        <button type="submit" className="sb dark" disabled={!valid||!validName}>{t('Create poster','Créer l’affiche')}</button>
      </footer>
    </form>
  </Dialog>
}
