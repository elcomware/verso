import { usePolicy } from '../../app/Policy'
import { requireLayers } from '../creative/access'
import { useRef } from 'react'
import { Shuffle } from 'lucide-react'
import { portrait } from '../composition/people'
import { inFolder } from './folderTree'
import { stack, type Layer } from './layers'
import type { Format, Page } from '../projects/model'
import type { LayerGroup } from './layerGroupGeometry'
import './portraitProperties.css'

type Props={
  group:LayerGroup; fr:boolean; page:Page; format:Format
  change:(patch:Partial<Page>,record?:boolean,gesture?:symbol)=>void
}
const swatches=['#532b21','#78432a','#aa5e38','#c58354','#e2a375','#f1c5a0','#f7d4ba']
type Options=Parameters<typeof portrait>[0]
const frame={x:0,y:0,w:1,h:1}

// Each of the ten paths occupies one range of four persistent element IDs.
// A translated, renamed, moved or reordered portrait remains recognisable.
function readPortrait(page:Page,folder:string,fr:boolean) {
  const members=stack(page).filter(l=>inFolder(l,folder))
  if(members.length!==10 || members.some(l=>l.folderId!==folder || l.kind!=='element' || !l.ink)) return
  const find=(start:number)=>members.find(l=>l.elementId!>=start&&l.elementId!<start+4)
  const face=find(151),hair=find(167),dress=find(179),collar=find(183)
  if(!face || !hair || !dress || !collar) return
  const options:Options={
    head:face.elementId!-151,hair:hair.elementId!-167,body:dress.elementId!-179,
    skin:face.ink!,cloth:dress.ink!,detail:collar.ink!,locale:fr?'fr':'en',
  }
  const original=portrait(options,frame)
  if(original.some(l=>!members.some(m=>m.elementId===l.elementId))) return
  return {options,original,members}
}

export function PortraitProperties({group,page,fr,change}:Props) {
  const rights=usePolicy()
  const gesture=useRef<symbol|undefined>(undefined)
  const source=readPortrait(page,group.layer.folderId!,fr)
  if(!source) return null
  const {options,original,members}=source
  const t=(en:string,french:string)=>fr?french:en
  function apply(patch:Partial<Options>,step?:symbol) {
    if(group.locked || members.some(l=>l.locked)) return
    const next=portrait({...options,...patch},frame)
    if(!requireLayers(next,rights))return
    const replacements=new Map<string,Layer>()
    original.forEach((part,i)=>{
      const current=members.find(l=>l.elementId===part.elementId)!
      const edited={...current,elementId:next[i].elementId}
      // Preserve colour overrides on highlights, hair, shadows and stitching.
      if(part.elementId!>=183&&part.elementId!<187) edited.ink=patch.detail??current.ink
      else if(current.ink?.toLowerCase()===part.ink?.toLowerCase()) edited.ink=next[i].ink
      replacements.set(current.id,edited)
    })
    change({layers:stack(page).map(l=>replacements.get(l.id)??l)},true,step)
  }
  function variation(){
    const other=(n:number)=>(n+1+Math.floor(Math.random()*3))%4
    apply({head:other(options.head),hair:other(options.hair),body:other(options.body)})
  }
  return <div className="pe-section ve-person-properties" data-access="art.portraits" >
    <div className="ve-person-fields">
      {([['head',t('Face','Visage')],['hair',t('Hair','Coiffure')],['body',t('Outfit','Tenue')]] as const)
        .map(([key,name])=><label key={key}>{name}
          <select aria-label={name} value={options[key]} onChange={e=>apply({[key]:+e.target.value})}>
            {[0,1,2,3].map(i=><option value={i} key={i}>{name} {i+1}</option>)}
          </select>
        </label>)}
    </div>
    <div className="ve-skins" role="group" aria-label={t('Skin tones','Teints')}>
      {swatches.map(c=><button type="button" key={c} style={{background:c}}
        aria-pressed={c===options.skin.toLowerCase()} aria-label={t('Skin tone ','Teint ')+c}
        onClick={()=>apply({skin:c})}/>)}
    </div>
    <div className="ve-person-fields">
      {([['skin',t('Skin','Peau')],['cloth',t('Fabric','Tissu')],['detail',t('Detail','Détail')]] as const)
        .map(([key,name])=><label key={key}>{name}
          <input type="color" value={options[key]} onFocus={()=>gesture.current=Symbol()}
            onChange={e=>apply({[key]:e.target.value},gesture.current)}/>
        </label>)}
    </div>
    <button data-access="action.layers.try_another_combination" type="button" onClick={variation}><Shuffle aria-hidden/>{t('Try another combination','Autre combinaison')}</button>
  </div>
}
