import {useState} from 'react'
import {ChevronLeft,ChevronRight,ArrowUpRight} from 'lucide-react'
import {Dialog} from '../../ui/UI'
import {usePolicy} from '../../app/Policy'
import {layerAccessKeys} from '../creative/access'
import {getSceneAccess} from '../animation/motionAccess'
import {isVideoProject} from '../plans/plans'
import {PreviewActions} from '../plans/PreviewActions'
import {Preview} from '../rendering/Preview'
import {formatInfo,type Project} from '../projects/model'
import {copyDoc} from './personalTemplate'
import './personalTemplatePreview.css'

type Props = {
  doc: Project
  close: ()=>void
  open: (copy:Project)=>Promise<void>
  plan: ()=>void
}

export function PersonalTemplatePreview({doc,close,open,plan}:Props) {
  const rights=usePolicy(),{fr}=rights
  const [position,go]=useState(0)
  const [busy,wait]=useState(false)
  const [issue,warn]=useState('')
  const [w,h]=formatInfo(doc.format)
  const movie=isVideoProject(doc)
  const requirements=['tool.templates',...(movie?['video']:[]),
    ...layerAccessKeys(doc.pages.flatMap(p=>p.layers??[])),...doc.pages.flatMap(p=>getSceneAccess(p.timing))]
  async function use(){
    if(busy||!rights.can('projects.write')||!requirements.every(key=>rights.requireAccess(key)))return
    if(doc.pages.length>rights.projectLimit(doc))return plan()
    wait(true)
    try {
      const copy=copyDoc(doc)
      if(movie||doc.pages.some(page=>page.timing?.source)){
        const {withLocalMediaCopy}=await import('../projects/portable')
        await withLocalMediaCopy(doc,id=>open({...copy,id,videoProject:true}))
      }else await open(copy)
      close()
    }catch(e){
      warn(e instanceof Error?e.message:fr?'Création de copie impossible.':'Could not open this copy.')
      wait(false)
    }
  }
  return <Dialog title={doc.name} width={600} close={()=>{if(!busy)close()}} closeLabel={fr?'Fermer':'Close'}>
    <div className="personal-proof">
      <Preview p={doc.pages[position]} format={doc.format} lang={doc.locale} scale={Math.min(1,940/Math.max(w,h))}/>
      <div className="sx">
        <small>{w} × {h} px · {doc.locale.toUpperCase()}</small>
        {doc.pages.length>1&&<>
          <span className="spacer"/>
          <button type="button" className="iconbtn" disabled={!position} aria-label={fr?'Page précédente':'Previous page'}
            onClick={()=>go(position-1)}><ChevronLeft/></button>
          <small>{position+1} / {doc.pages.length}</small>
          <button type="button" className="iconbtn" disabled={position>=doc.pages.length-1} aria-label={fr?'Page suivante':'Next page'}
            onClick={()=>go(position+1)}><ChevronRight/></button>
        </>}
      </div>
      <PreviewActions access={requirements} pages={doc.pages.length}>
        <button className="sb dark" disabled={busy||!rights.can('projects.write')} onClick={()=>void use()}>
          {busy?(fr?'Ouverture…':'Opening…'):(fr?'Ouvrir une copie':'Open a copy')}<ArrowUpRight size={16}/>
        </button>
      </PreviewActions>
      {issue&&<p role="alert">{issue}</p>}
    </div>
  </Dialog>
}
