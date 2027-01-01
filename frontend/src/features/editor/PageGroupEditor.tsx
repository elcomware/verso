import {useState} from 'react'
import {ArrowDown,ArrowUp,FolderPlus,FolderTree} from 'lucide-react'
import {Dialog} from '../../ui/UI'
import {id,type Page} from '../projects/model'
import {contiguous,createPageGroup,groupPath,groupsOf,maxGroupDepth,moveGroupInto,movePageGroup,movePageToGroup,renamePageGroup,ungroupPages,validGroupName} from '../projects/pageGroups'
export function PageGroupEditor({pages,active,scene,fr,close,commit}:{
  pages:Page[];active:Page;scene:boolean;fr:boolean;close:()=>void;commit:(pages:Page[])=>void
}){
  const t=(en:string,french:string)=>fr?french:en
  const unit=scene?t('scene','scène'):t('page','page')
  const registry=groupsOf(pages),current=groupPath(active).at(-1)?.id??''
  const [destination,choose]=useState(current)
  const [parent,setParent]=useState(current)
  const [newName,name]=useState('')
  const [selected,select]=useState(current||registry.keys().next().value||'')
  const group=registry.get(selected)
  const [rename,setRename]=useState(group?.path.at(-1)?.name??'')
  const [groupParent,setGroupParent]=useState(group?.path.at(-2)?.id??'')
  const options=[...registry.entries()]
  const caption=(path:ReturnType<typeof groupPath>)=>path.map(g=>g.name).join(' / ')
  const root=t('Root (no group)','Racine (sans groupe)')
  const optionRows=(filter:(key:string)=>boolean=()=>true)=>options.filter(([key])=>filter(key)).map(([key,g])=>
    <option key={key} value={key}>{caption(g.path)}</option>)
  const run=(next:Page[]|undefined)=>{if(next){commit(next);close()}}
  const up=group?movePageGroup(pages,selected,-1):undefined,down=group?movePageGroup(pages,selected,1):undefined
  const relocated=group?moveGroupInto(pages,selected,groupParent):undefined
  const placement=movePageToGroup(pages,active.id,destination)
  const chosenParent=parent?registry.get(parent)?.path:[]
  return <Dialog title={scene?t('Scene groups','Groupes de scènes'):t('Page groups','Groupes de pages')} width={500} close={close} closeLabel={t('Close','Fermer')}>
    <div className="page-group-editor">
      <p>{t('Renaming or collapsing groups does not change order. Moving pages or scenes into a group may change their sequence. Empty groups are removed.',
        'Renommer ou replier un groupe ne change pas l’ordre. Déplacer des pages ou scènes vers un groupe peut changer leur ordre. Les groupes vides disparaissent.')}</p>
      <section>
        <h3><FolderTree size={16}/>{t('Move active '+unit,'Déplacer la '+unit+' active')}</h3>
        <small>{t('Current group: ','Groupe actuel : ')}{current?caption(groupPath(active)):root}</small>
        <label>{t('Destination group','Groupe de destination')}
          <select aria-label={t('Destination group','Groupe de destination')} value={destination} onChange={e=>choose(e.target.value)}><option value="">{root}</option>{optionRows()}</select>
        </label>
        <button className="sb" disabled={!placement} onClick={()=>run(placement)}>{t('Move active '+unit,'Déplacer la '+unit+' active')}</button>
      </section>
      <section>
        <h3><FolderPlus size={16}/>{t('Create group with active '+unit,'Créer un groupe avec la '+unit+' active')}</h3>
        <label>{t('New group name','Nom du nouveau groupe')}<input value={newName} maxLength={80} onChange={e=>name(e.target.value)}/></label>
        <label>{t('Parent group','Groupe parent')}<select aria-label={t('Parent group','Groupe parent')} value={parent} onChange={e=>setParent(e.target.value)}>
          <option value="">{root}</option>{optionRows(key=>(registry.get(key)?.path.length??0)<maxGroupDepth)}</select></label>
        <button className="sb dark" disabled={!validGroupName(newName.trim())||!chosenParent||chosenParent.length>=maxGroupDepth}
          onClick={()=>run(createPageGroup(pages,active.id,parent,{id:id(),name:newName.trim()}))}>{t('Create group','Créer le groupe')}</button>
      </section>
      {options.length>0&&<section>
        <h3>{t('Manage existing group','Gérer un groupe existant')}</h3>
        <label>{t('Group','Groupe')}<select aria-label={t('Group','Groupe')} value={selected} onChange={e=>{
          const key=e.target.value,g=registry.get(key)
          select(key);setRename(g?.path.at(-1)?.name??'');setGroupParent(g?.path.at(-2)?.id??'')
        }}>{optionRows()}</select></label>
        {group&&<>
          <label>{t('Group name','Nom du groupe')}<input value={rename} maxLength={80} onChange={e=>setRename(e.target.value)}/></label>
          <button className="sb" disabled={!validGroupName(rename.trim())||group.path.at(-1)?.name===rename.trim()}
            onClick={()=>run(renamePageGroup(pages,selected,rename.trim()))}>{t('Rename group','Renommer le groupe')}</button>
          <div className="page-group-order">
            <button className="sb" disabled={!up} onClick={()=>run(up)}><ArrowUp size={16}/>{t('Move group up','Monter le groupe')}</button>
            <button className="sb" disabled={!down} onClick={()=>run(down)}><ArrowDown size={16}/>{t('Move group down','Descendre le groupe')}</button>
          </div>
          {!contiguous(group.indices)&&<small>{t('This group continues in multiple runs. Move it into another group to collect its members, or reorder individual pages.',
            'Ce groupe se poursuit sur plusieurs plages. Déplacez-le vers un autre groupe pour rassembler ses membres, ou réordonnez les pages.')}</small>}
          <label>{t('Move group into','Déplacer le groupe vers')}<select aria-label={t('Move group into','Déplacer le groupe vers')} value={groupParent} onChange={e=>setGroupParent(e.target.value)}>
            <option value="">{root}</option>{optionRows(key=>!registry.get(key)?.path.some(g=>g.id===selected))}</select></label>
          <button className="sb" disabled={!relocated} onClick={()=>run(relocated)}>{t('Move group','Déplacer le groupe')}</button>
          <button className="sb" onClick={()=>run(ungroupPages(pages,selected))}>{t('Ungroup (keep all '+unit+'s)','Dissocier (conserver toutes les '+unit+'s)')}</button>
        </>}
      </section>}
      <footer><button className="sb" onClick={close}>{t('Close','Fermer')}</button></footer>
    </div>
  </Dialog>
}
