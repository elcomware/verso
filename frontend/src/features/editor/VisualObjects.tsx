import { useMemo, useState } from 'react'
import {
  CalendarDays, ChartBar, Gauge, Hash, ListOrdered, MousePointerClick,
  Quote, UserRound, type LucideIcon,
} from 'lucide-react'
import type { Format, Locale, Page } from '../projects/model'
import type { Layer } from '../layers/layers'
import type { LayerGroup } from '../layers/layerGroupGeometry'
import { usePolicy } from '../../app/Policy'
import {
  graphics, graphicDefaults, graphicLayers, graphicLimit, graphicNames, graphicStyle, type Graphic,
} from '../catalog/graphicLayers.ts'
import { editGraphic, readGraphic, type GraphicDraft } from './graphicEditing'
import './visualObjects.css'

const presets: Record<Graphic, [LucideIcon,string]> = {
  'Progress bar': [Gauge,'Progression'],
  'Compare values': [ChartBar,'Comparaison'],
  'Process steps': [ListOrdered,'Étapes'],
  'Key figure': [Hash,'Chiffre clé'],
  'Speaker title': [UserRound,'Intervenant'],
  'Event details': [CalendarDays,'Événement'],
  'Call to action': [MousePointerClick,'Appel à l’action'],
  Quote: [Quote,'Citation'],
}
const labels:Record<string,string> = {
  Measure:'Indicateur', Percent:'Pourcentage', Label:'Libellé', Value:'Valeur', Step:'Étape',
  Figure:'Chiffre', Name:'Nom', Role:'Fonction', Event:'Événement', Date:'Date', Time:'Heure',
  Location:'Lieu', Action:'Action', Quote:'Citation', Attribution:'Auteur',
}
function measureText() {
  const ctx=document.createElement('canvas').getContext('2d')
  if(!ctx) return
  return (text:string, face:string, bold:boolean)=>{
    ctx.font=(bold?'700 ':'400 ')+'100px '+face
    return ctx.measureText(text).width/100
  }
}

export function VisualObjects({page,format,lang,insert}: {
  page:Page; format:Format; lang:Locale; insert:(layers:Layer[])=>void
}) {
  const rights=usePolicy()
  const [error, warn]=useState('')
  const fr=lang==='fr'
  function add(name:Graphic) {
    const libraryItem='graphic.'+name
    if(!rights.requireAccess(libraryItem))return
    try {
      const layers=graphicLayers(name,graphicDefaults(name,lang),graphicStyle(page),format,measureText())
      const limit=graphicLimit(page,layers.length)
      if(limit) return warn(fr?`Ce graphique nécessite ${layers.length} calques. La limite est de 64 par page.`:limit)
      warn('')
      if(fr) for(const layer of layers) layer.folderName=presets[name][1]
      insert(layers.map(l=>({...l,libraryItem})))
    } catch {
      warn(fr?'Ce graphique ne tient pas dans ce format.':'This graphic does not fit this format.')
    }
  }
  return <div className="vo-picker">
    {graphicNames.map(name=>{
      const [Icon,french]=presets[name]
      return <button type="button" key={name} data-access={'graphic.'+name} onClick={()=>add(name)}>
        <Icon aria-hidden/>{fr?french:name}
      </button>
    })}
    {error&&<small role="alert">{error}</small>}
  </div>
}

type InspectorProps = { group:LayerGroup; page:Page; fr:boolean; format:Format; change:(patch:Partial<Page>)=>void }
export function GraphicInspector({group,page,fr,format,change}: InspectorProps) {
  const rights=usePolicy()
  const folder=group.layer.folderId!
  const selection=useMemo(()=>readGraphic(page,folder,fr?'fr':'en',format),[page,folder,fr,format])
  if(!selection || !rights.enabled('tool.graphics')) return null
  return <Properties key={JSON.stringify([folder,fr,selection.original])}
    selection={selection} page={page} locked={group.locked} change={change}/>
}

function Properties({selection,page,locked,change}: {
  selection: NonNullable<ReturnType<typeof readGraphic>>; page:Page; locked:boolean; change:InspectorProps['change']
}) {
  const {name,original,lang}=selection
  const fr=lang==='fr'
  const t=(en:string,french:string)=>fr?french:en
  const [draft,set]=useState<GraphicDraft>(original)
  const [measure]=useState(measureText)
  const changed=JSON.stringify(draft)!==JSON.stringify(original)
  const result=useMemo(()=>{
    if(locked || !changed) return {}
    try { return {layers:editGraphic(page,selection,draft,measure)} }
    catch(e) {
      return {error:fr?'Vérifiez les valeurs, la longueur du texte et la position.':
        e instanceof Error?e.message:'Check your entries.'}
    }
  },[page,selection,draft,measure,changed,locked])
  return <form className="pe-section vo-settings" noValidate onSubmit={e=>{
    e.preventDefault()
    if(!locked && result.layers) {change({layers:result.layers});set(original)}
  }}>
    <div className="vo-data" data-compare={name==='Compare values'}>
      {graphics[name].map(f=>{
        const label=fr?f.name.replace(/^\w+/,key=>labels[key]??key):f.name
        const input={
          value:draft.data[f.name], required:true, 'aria-label':label,
          onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>
            set({...draft,data:{...draft.data,[f.name]:e.target.value}}),
        }
        return <label key={f.name}>{label}
          {f.name==='Quote'?<textarea {...input} maxLength={f.length} rows={3}/>:
           f.max!==undefined?<input {...input} type="number" min={0} max={f.max} step="0.01" inputMode="decimal"/>:
           <input {...input} type="text" maxLength={f.length}/>}
        </label>
      })}
    </div>
    <div className="vo-style">
      <label>Position
        <select aria-label="Position" value={draft.position} onChange={e=>set({...draft,position:e.target.value as GraphicDraft['position']})}>
          {original.position==='custom'&&<option value="custom">{t('Current','Actuelle')}</option>}
          <option value="top">{t('Top','Haut')}</option>
          <option value="middle">{t('Middle','Milieu')}</option>
          <option value="bottom">{t('Bottom','Bas')}</option>
        </select>
      </label>
      <label>{t('Theme','Thème')}
        <select aria-label={t('Theme','Thème')} value={draft.theme} onChange={e=>set({...draft,theme:e.target.value as GraphicDraft['theme']})}>
          <option value="light">{t('Light','Clair')}</option>
          <option value="dark">{t('Dark','Sombre')}</option>
        </select>
      </label>
      <label>Accent
        <input data-access="action.editor.accent_colour" type="color" aria-label={t('Accent colour','Couleur d’accent')} value={draft.accent}
          onChange={e=>set({...draft,accent:e.target.value})}/>
      </label>
    </div>
    {result.error&&<small role="alert">{result.error}</small>}
    <button type="submit" disabled={!result.layers}>{t('Apply changes','Appliquer')}</button>
  </form>
}
