import {useEffect,useState} from 'react'
import {Copy,Eye,X} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {request} from '../projects/project'
import {formatInfo,type Project,type Summary} from '../projects/model'
import {privateDesign} from '../projects/verso'
import {ownerScope} from '../../adapters/ownerScope'
import {usePolicy} from '../../app/Policy'
import {Preview} from '../rendering/Preview'
import {canReuseLayers,layerAccessKeys} from '../creative/access'
import './readOnly.css'

export function ReadOnlyProject({item,workspace,close,duplicate}:{
  item:Pick<Summary,'id'|'revision'|'name'>;workspace:string;close:()=>void;duplicate:()=>void
}){
  const dialog=useModalFocus()
  const policy=usePolicy()
  const [project,load]=useState<Project>()
  const [failed,error]=useState(false)
  const [notice,explain]=useState(true)
  const [page,seek]=useState(0)
  const t=(en:string,fr:string)=>policy.fr?fr:en
  useEffect(()=>{
    const controller=new AbortController()
    request<Project>('/'+encodeURIComponent(item.id),{signal:controller.signal,cache:'no-store'}).then(p=>{
      if(controller.signal.aborted)return
      if(p.id!==item.id||p.revision!==item.revision||(privateDesign(p)&&!ownerScope(workspace)))error(true)
      else load(p)
    }).catch(()=>{if(!controller.signal.aborted)error(true)})
    return ()=>controller.abort()
  },[item.id,item.revision,workspace])
  const layers=project?.pages.flatMap(pg=>pg.layers??[])??[]
  const canCopy=!!project&&policy.can('projects.write')&&policy.can('assets.read')&&
    project.pages.length<=policy.projectLimit(project)&&canReuseLayers(layers,policy)&&
    layerAccessKeys(layers).every(key=>policy.enabled(key))
  const [w,h]=formatInfo(project?.format??'portrait')
  const title=t('View-only project','Projet en lecture seule')
  const copy=canCopy&&<button className="ro-copy" onClick={duplicate}><Copy/>{t('Make a copy','Créer une copie')}</button>
  return <dialog className="ro-view" aria-label={title} ref={dialog} onCancel={close}>
    <header inert={!!project&&notice}><Eye/><strong>{item.name}</strong><span>{title}</span>{!notice&&copy}
      <button title={t('Close','Fermer')} onClick={close}><X/></button></header>
    {failed?<p role="alert">{t('Project unavailable. Refresh your projects.','Projet indisponible. Actualisez vos projets.')}</p>:
      project?<>
        <div className="ro-paper">
          <Preview key={page} p={project.pages[page]} format={project.format} lang={project.locale}
            scale={Math.min(1,1800/Math.max(w,h))} description={project.pages[page][project.locale].alt||item.name}/>
        </div>
        <nav inert={notice}>
          <button disabled={page===0} onClick={()=>seek(page-1)}>{t('Previous','Précédente')}</button>
          <span role="status">{page+1} / {project.pages.length}</span>
          <button disabled={page===project.pages.length-1} onClick={()=>seek(page+1)}>{t('Next','Suivante')}</button>
        </nav>
        {notice&&<div className="ro-overlay"><section>
          <button className="ro-dismiss" title={t('Close','Fermer')} onClick={close}><X/></button>
          <h2>{title}</h2>
          <div><Preview p={project.pages[page]} format={project.format} lang={project.locale} scale={112/Math.max(w,h)}/>
            <strong>{item.name}<small>{w} × {h} px</small></strong></div>
          <p>{canCopy?t('You can preview this project. Make a copy to edit it separately.',
            'Vous pouvez voir le projet. Créez une copie pour modifier une version distincte.'):
            t('This project can only be viewed with your current permissions.','Vos droits autorisent uniquement la consultation.')}</p>
          <footer><button onClick={()=>explain(false)}>{t('Keep viewing','Continuer à consulter')}</button>{copy}</footer>
        </section></div>}
      </>:<p role="status">{t('Opening…','Ouverture…')}</p>}
  </dialog>
}
