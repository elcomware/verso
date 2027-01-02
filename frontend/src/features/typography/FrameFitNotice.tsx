import {useState} from 'react'
import {usePolicy} from '../../app/Policy'
import {update,type Layer} from '../layers/layers'
import {compose,type Item,type Scene} from '../rendering/scene'
import type {Page,Format,Locale} from '../projects/model'
import {fitFontSize,textFrameOverflow} from './textFrameFit'
import {TriangleAlert} from 'lucide-react'

export function FrameFitNotice({item,scene,page,format,lang,change}:{item:Item;scene:Scene;page:Page;format:Format;lang:Locale;change:(patch:Partial<Layer>)=>void}){
 const rights=usePolicy(),fr=rights.fr
 const [failed,setFailed]=useState(false)
 const limit=textFrameOverflow(item,scene)
 if(limit===undefined)return null
 const t=(en:string,french:string)=>fr?french:en
 function fit(){
  if(limit===undefined||item.l.locked||!rights.can('projects.write')||!rights.requireAccess('layer.size'))return
  const size=fitFontSize(item.nominal,limit,value=>{
   const next={...page,...update(page,item.l,{size:value})}
   return compose(next,format,lang).items.find(i=>i.l.id===item.l.id)?.h??Infinity
  })
  if(size===undefined){setFailed(true);return}
  setFailed(false);change({size})
 }
 return <div className="frame-fit-notice">
  <span><TriangleAlert size={14} aria-hidden/>{t('Text exceeds its frame and overlaps another area.','Le texte dépasse son cadre et chevauche une autre zone.')}</span>
  <button type="button" data-access="layer.size" disabled={item.l.locked||!rights.can('projects.write')}
   title={t('Reduce the font size without moving the frame or changing the text.','Réduire la taille du texte sans déplacer son cadre ni modifier le texte.')} onClick={fit}>
   {t('Fit text to frame','Ajuster le texte au cadre')}
  </button>
  {failed&&<small role="status">{t('Text cannot fit at a readable size. Enlarge its frame or shorten the text.','Le texte ne tient pas à une taille lisible. Agrandissez son cadre ou raccourcissez le texte.')}</small>}
 </div>
}
