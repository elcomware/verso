import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { RotateCcw, Search, History } from 'lucide-react'
import type { Layer } from '../layers/layers'
import { usePolicy } from '../../app/Policy'
import { plain } from './SidePanels'

type Tab = 'Content'|'Layout'|'Appearance'|'Motion'
const tabs: Record<Tab,string> = {Content:'Contenu',Layout:'Disposition',Appearance:'Aspect',Motion:'Animation'}
const fields = {
  Position: ['x','y','w','h','angle','opacity'],
  Typography: ['size','face','tracking','leading','align','bold','italic','underline'],
  Fill: ['ink','textBackground','elementPaper','hidden'],
  Crop: ['zoom','cropX','cropY','photoFit','mask','feather','flipX','flipY','trim'],
  Animation: ['window'],
} as const
type Key = typeof fields[keyof typeof fields][number]
const labels:Record<Key,[string,string]>={
  x:['X','X'],y:['Y','Y'],w:['Width','Largeur'],h:['Height','Hauteur'],angle:['Rotation','Rotation'],
  opacity:['Opacity','Opacité'],size:['Font size','Corps'],face:['Typeface','Police'],tracking:['Tracking','Approche'],
  leading:['Line height','Interligne'],align:['Alignment','Alignement'],bold:['Bold','Gras'],italic:['Italic','Italique'],
  underline:['Underline','Souligné'],ink:['Layer colour','Couleur du calque'],textBackground:['Text background','Fond du texte'],
  elementPaper:['Element background','Fond de l’élément'],
  hidden:['Hidden','Masqué'],zoom:['Zoom','Zoom'],cropX:['Horizontal','Horizontal'],cropY:['Vertical','Vertical'],
  photoFit:['Fit image','Ajuster'],mask:['Mask','Masque'],feather:['Feather','Fondu'],flipX:['Flip horizontally','Miroir horizontal'],
  flipY:['Flip vertically','Miroir vertical'],trim:['Trim','Recadrage'],window:['Visibility window','Durée de visibilité'],
}
const categories:Record<string,Tab> = {Content:'Content',Contenu:'Content',Position:'Layout','Stack order':'Layout',
  Typography:'Appearance',Fill:'Appearance',Crop:'Appearance',Animation:'Motion'}
const settings=createContext<{tab:Tab|null; query:string; changed:boolean}>({tab:null,query:'',changed:false})
export function useSection(title:string) {
  const {tab,query,changed}=useContext(settings)
  const names=fields[title as keyof typeof fields]??[]
  const terms=plain([title,...names.flatMap(key=>labels[key]),title==='Animation'?'duration durée timing':'',
    title==='Typography'?'font letter highlight script couleur surlignage':title==='Content'||title==='Contenu'?'text texte':''].join(' '))
  const matches=query?plain(query).split(/\s+/).every(s=>terms.includes(s)):tab===null||tab===categories[title]
  return {visible:!changed && matches, expand:!!query}
}

export function InspectorTools({layer,fr,reset,children}:{
  layer:Layer; fr:boolean; reset:(value:Partial<Layer>)=>void; children:ReactNode
}) {
  const video = usePolicy().enabled('video')
  const initialTab:Tab=layer.kind==='text'?'Content':(layer.kind==='image'||layer.kind==='element')?'Appearance':'Layout'
  const [tab,choose]=useState<Tab>(initialTab)
  const [query,find]=useState('')
  const [changed,only]=useState(false)
  const initial=useRef(layer).current
  const choices=(Object.keys(tabs) as Tab[]).filter(t=>(t!=='Content'||layer.kind==='text')&&
    (t!=='Motion'||video)&&(t!=='Appearance'||layer.kind!=='brand'))
  const different=Object.values(fields).flat().filter(key=>JSON.stringify(initial[key])!==JSON.stringify(layer[key]))
  const search=fr?'Chercher un réglage':'Find a setting'
  const clear=()=>{choose(initialTab);find('');only(false)}
  const changedLabel=fr?'Modifications depuis la sélection':'Changes since selection'
  return <settings.Provider value={{tab,query:query.trim(),changed}}>
    <div className="ss-settings">
      <div role="group" aria-label={fr?'Réglages du calque':'Layer settings'} className="ss-tabs"
        onKeyDown={e=>{
          const index=choices.indexOf(tab)
          const next=e.key==='Home'?0:e.key==='End'?choices.length-1:e.key==='ArrowRight'?(index+1)%choices.length:
            e.key==='ArrowLeft'?(index-1+choices.length)%choices.length:-1
          if(next<0)return
          e.preventDefault();e.stopPropagation()
          const target=e.currentTarget.querySelectorAll('button')[next]
          target.focus();target.click()
        }}>
        {choices.map(t=><button type="button" key={t} aria-pressed={!query&&!changed&&tab===t}
          onClick={()=>{choose(t);find('');only(false)}}>{fr?tabs[t]:t}</button>)}
      </div>
      <div className="ss-search"><Search/>
        <input aria-label={search} placeholder={search} type="search" value={query} onChange={e=>{find(e.target.value);only(false)}}/>
        <button type="button" title={changedLabel} aria-label={changedLabel} aria-pressed={changed}
          onClick={()=>{only(!changed);find('')}}><History aria-hidden="true"/>{different.length}</button>
      </div>
      {changed && <div className="ss-overrides">
        <small>{changedLabel}</small>
        {different.map(key=>{
          const label=labels[key][fr?1:0]
          const value=layer[key]
          return <div key={key}>{label}
            <output>{typeof value==='number'?+value.toFixed(4):typeof value==='object'?JSON.stringify(value):String(value??'—')}</output>
            <button type="button" aria-label={(fr?'Réinitialiser ':'Reset ')+label} disabled={layer.locked}
              onClick={()=>reset({[key]:initial[key]})}><RotateCcw/></button>
          </div>
        })}
        {!different.length&&<p role="status">{fr?'Aucun réglage de calque modifié.':'No layer settings changed.'}</p>}
        <button type="button" onClick={clear}>{fr?'Retour aux réglages':'Back to settings'}</button>
      </div>}
    </div>
    <div className="ss-inspector-body" role="region" key={changed?'changes':query?'search':tab}
      aria-label={changed?changedLabel:query?search:fr?tabs[tab]:tab}>{!changed&&children}
      {query.trim()&&<small className="ss-no-settings" role="status">{fr?'Aucun réglage trouvé.':'No setting matches.'}
        <button type="button" onClick={clear}>{fr?'Effacer la recherche':'Clear search'}</button></small>}
    </div>
  </settings.Provider>
}
