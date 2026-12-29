import { usePolicy } from '../../app/Policy'
import { getMotionAccess } from './motionAccess'
import { useState } from 'react'
import { PenLine } from 'lucide-react'
import { Num } from '../../ui/NumberField'
import type { Page, Project } from '../projects/model'
import { inFolder } from '../layers/folderTree'
import { drawingMembers, drawingRange, drawGroup, orderedGroup } from './groupDrawing'
import { longerScene } from './fitMotion'
import { HandPicker } from './HandPicker'
import { ScenePreview } from './ScenePreview'
import './motionPanel.css'

type Props={page:Page;project:Project;folderId:string;fr:boolean;change:(patch:Partial<Page>)=>void;compact?:boolean}
export function GroupDrawing({page,project,folderId,fr,change,compact=false}:Props) {
  const rights=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [replaceId,ask]=useState('')
  const items=drawingMembers(page,folderId,project.locale)
  const locked=page.layers?.some(l=>inFolder(l,folderId)&&l.locked)
  if(!items.length)return null
  if(locked)return <small>{t('Unlock the group to draw all its parts.','Déverrouillez le groupe pour dessiner ses éléments.')}</small>
  const range=drawingRange(page,items)
  const active=orderedGroup(items)
  const prior=items.some(l=>l.motion||l.entrance)
  const apply=(duration?:number)=>{
    if(!rights.requireAccess('motion.group'))return
    const layers=drawGroup(page,folderId,project.locale,duration)
    if(layers&&layers.every(l=>!inFolder(l,folderId)||l.hidden||getMotionAccess(l).every(key=>rights.requireAccess(key))))change({layers})
    ask('')
  }
  const first=items[0],last=items.at(-1)!
  const start=first.motion?.startTime??0
  const duration=(last.motion?.startTime??0)+(last.motion?.drawDuration??1200)-start
  const clipped=start<range.from || start+duration>range.end
  const title=t('Draw whole group','Dessiner tout le groupe')
  const fit=range.max>=range.min
  const extend=!fit?longerScene(page,p=>drawingRange(p,items).max>=range.min):undefined
  return <div className="vf-object-motion om-draw-group">
    {!fit?<div className="om-fix">
      <span>{t('The visible parts need more time together.','Les éléments visibles ont besoin de plus de temps ensemble.')}</span>
      {extend?<button data-access="action.animation.extend_scene" type="button" className="vf-adjust" onClick={()=>change(extend)}>{t('Extend scene','Prolonger la scène')}</button>:
        <span>{t('Increase the overlap of their visibility windows.','Augmentez la période de visibilité commune.')}</span>}
    </div>:!active?<>{prior&&replaceId===folderId?<div className="om-fix">
      <span>{t('Replace timing and effects on the visible parts?', 'Remplacer les durées et effets des éléments visibles ?')}</span>
      <div><button type="button" data-access="motion.group" onClick={()=>apply()}>{t('Replace effects','Remplacer')}</button>
        <button type="button" onClick={()=>ask('')}>{t('Cancel','Annuler')}</button></div>
    </div>:<button type="button" className="vf-adjust" data-access="motion.group" onClick={()=>prior?ask(folderId):apply()}>
      <PenLine aria-hidden/>{title}
    </button>}
      <small>{items.length} {t('visible parts, drawn one after another.','éléments visibles, dessinés à la suite.')}</small>
    </>:<>
      <small>{t('Group drawing','Dessin du groupe')} · {items.length} {t('parts','éléments')}</small>
      <div data-access="motion.group"><Num text={t('Group drawing duration','Durée du dessin')} caption={t('Duration','Durée')} unit="s"
        min={range.min/1000} max={range.max/1000} value={duration/1000} step={.05} change={s=>apply(s*1000)}/></div>
      {clipped&&<button type="button" className="vf-adjust" data-access="motion.group" onClick={()=>apply(Math.max(range.min,Math.min(duration,range.max)))}>
        {t('Fit animation','Adapter l’animation')}
      </button>}
      {!compact&&<>
        <ScenePreview fr={fr} page={page} project={project} selected={first.id}/>
        <HandPicker motion={first.motion} pose="write" fr={fr} start={()=>apply()}
          edit={patch=>{
            const layers=page.layers?.map(l=>items.includes(l)?{...l,motion:{...l.motion,...patch}}:l)
            if(patch.presenterEnabled===false||rights.requireAccess('motion.group')&&
              layers?.every(l=>!items.some(x=>x.id===l.id)||getMotionAccess(l).every(k=>rights.requireAccess(k))))change({layers})
          }}>
          <small>{t('Hand settings apply to this entire group.','Ces réglages s’appliquent à tout le groupe.')}</small>
        </HandPicker>
      </>}
    </>}
    {active&&<button type="button" className="vf-adjust"
      onClick={()=>change({layers:page.layers?.map(l=>items.includes(l)?{...l,motion:undefined}:l)})}>
      {t('Remove group animation','Supprimer l’animation du groupe')}
    </button>}
  </div>
}
