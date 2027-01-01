import { useState } from 'react'
import { Check, FolderClosed, FolderPlus } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { id } from '../projects/model'
import type { PreviewLookup } from '../projects/project'
import { FolderEditor } from './FolderEditor'
import { RecentCover } from './ProjectCover'
import type { LibraryItem } from './projectLibrary'
import { folderLabel, type Folder } from './workspaceFolders'

type Props = {
  items: LibraryItem[]
  folders: Folder[]
  workspace: string
  previewOf?: PreviewLookup
  problem: string
  save: (folder: Folder) => boolean
  close: () => void
  move: (destination: string) => void
}

export function ProjectMove({ items, folders, workspace, previewOf, problem, save, close, move }: Props) {
  const {fr, requireAccess} = usePolicy()
  const t = (en:string, french:string) => fr ? french : en
  const [destination, aim] = useState('')
  const [creating, create] = useState(false)
  const home = t('My projects', 'Mes projets')
  const location = (v:LibraryItem) => folders.find(f=>f.items.includes(v.id))
  const source = new Set(items.map(v=>location(v)?.id ?? ''))
  const label = (key:string) => folderLabel(folders,key)||home
  const title = t('New folder','Nouveau dossier')
  const cancel = () => creating ? create(false) : close()
  const valid = !destination || folders.some(f=>f.id===destination)
  const count = items.length
  const names = items.slice(0,2).map(v=>v.name).join(t(' and ',' et '))
  const prompt = count === 1 ? t('Move project','Déplacer le projet')
    : t('Move '+count+' projects', 'Déplacer '+count+' projets')
  return <Dialog key={creating?'create':'choose'} width={514} close={cancel}
    title={creating ? title : prompt} closeLabel={t('Close','Fermer')}>
    {problem && <p role="alert">{problem}</p>}
    {creating ? <FolderEditor folders={folders} fr={fr} remove={()=>{}} close={cancel}
      save={(name,colour,parent)=>{
        if(!requireAccess('tool.folders'))return
        const folder = {id:id(),name,colour,items:[],parent:parent||undefined}
        if(!save(folder))return
        aim(folder.id)
        create(false)
      }}/> :
      <div className="ws-modal project-move">
        <div className="move-summary">
          {items.slice(0,2).map(item=><span className="recent-cover" key={item.id} aria-hidden="true">
            <RecentCover item={item} workspace={workspace} previewOf={previewOf}/>
          </span>)}
          <div><strong>{names}{count>2 ? ' +'+(count-2) : ''}</strong>
            <small>{source.size===1 ? t('From ','Depuis ')+label(location(items[0])?.id??'')
              : t('From multiple folders', 'Depuis plusieurs dossiers')}</small></div>
        </div>
        <div className="move-heading"><span>{t('Destination','Destination')}</span>
          <button className="sb" data-access="tool.folders" onClick={()=>create(true)}>
            <FolderPlus size={17}/>{title}
          </button>
        </div>
        <div className="move-choices" role="radiogroup" aria-label={t('Destination','Destination')}>
          {[{id:'',name:home,colour:''},...folders].map(f=>
            <label key={f.id}>
              <input type="radio" name="move-destination" value={f.id} aria-label={label(f.id)}
                checked={destination===f.id} onChange={()=>aim(f.id)}/>
              <FolderClosed size={17} style={{color:f.colour}}/>
              <span>{label(f.id)}</span>
              {destination===f.id && <Check size={17}/>}
            </label>)}
        </div>
        <footer className="sx">
          <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" disabled={!valid || !count || (source.size===1 && source.has(destination))}
            data-access="tool.folders" onClick={()=>{if(requireAccess('tool.folders'))move(destination)}}>
            {t('Move to ','Déplacer vers ')}{label(destination)}
          </button>
        </footer>
      </div>}
  </Dialog>
}
