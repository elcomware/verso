import { Clapperboard, PenLine, RotateCcw } from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { TimingFields } from '../canvas/LayerFields'
import { drawingMembers } from '../animation/groupDrawing'
import { GroupDrawing } from '../animation/GroupDrawing'
import type { Page, Project } from '../projects/model'
import type { Layer } from './layers'
import { editMembers } from './groupEdits'
import { GroupSection } from './GroupSections'

function timing(l:Layer){
  return {window:l.window,entrance:l.entrance,entranceDelay:l.entranceDelay,entranceDuration:l.entranceDuration}
}

export function GroupMotion({a,page,project,change}:{
  project:Project
  a:ReturnType<typeof useCanvas>;page:Page;change:(patch:Partial<Page>)=>void
}){
  const {items,locked,layer}=a.group!
  const reference=timing(a.item!.l)
  const mixed=items.some(({l})=>JSON.stringify(timing(l))!==JSON.stringify(reference))
  const t=(en:string,fr:string)=>a.fr?fr:en
  const patch=(delta:Partial<Layer>)=>{
    const layers=editMembers(page,layer.folderId!,delta)
    if(layers)change({layers})
  }
  const parts=drawingMembers(page,layer.folderId!,project.locale)
  return <>
    {!!parts.length&&<GroupSection tab="Motion" section="Animation" icon={PenLine} title={t('Group drawing','Dessin du groupe')}
      locked={locked} detail={parts.length} keywords="draw doodle hand group sketch sequence dessiner groupe main animation">
      <GroupDrawing page={page} project={project} fr={a.fr} folderId={layer.folderId!} change={change}/>
    </GroupSection>}
    <GroupSection tab="Motion" section={!parts.length?'Animation':undefined} icon={Clapperboard} title={t('Layer timing','Durée des calques')}
      locked={locked} keywords="timing delay duration show visible motion entrance start end animation délai durée début fin entrée">
    {mixed?<>
      <small>{t('These layers have different timings.','Les calques ont des durées différentes.')}</small>
      <button type="button" className="vf-adjust" data-access="motion.match" onClick={()=>patch(reference)}>
        {t('Match selected layer timing','Reprendre la durée du calque sélectionné')}
      </button>
      <button type="button" className="vf-adjust"
        onClick={()=>patch({window:undefined,entrance:undefined,entranceDelay:undefined,entranceDuration:undefined})}>
        <RotateCcw/>{t('Reset all timings','Réinitialiser les durées')}
      </button>
    </>:<>
      <TimingFields a={{...a,patch}} duration={page.duration}/>
      <small>{t('Changes apply to every layer in Video.','Les changements s’appliquent à tous les calques dans Vidéo.')}</small>
    </>}
    </GroupSection>
  </>
}
