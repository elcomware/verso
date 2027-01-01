import {Columns2, Folder, Rows2, Trash2, ArrowUpLeft, LayoutPanelTop, Layers3} from 'lucide-react'
import type {useCanvas} from '../canvas/Canvas'
import type {Page} from '../projects/model'
import {containerPaths,maxFlowGap,type FlowAlign} from './containers'
import {Num} from '../../ui/NumberField'
import {GroupSections,GroupSection} from './GroupSections'
import {inFolder} from './folderTree'
import './containerProperties.css'

type Props={a:ReturnType<typeof useCanvas>;page:Page}

export function ContainerName({a,page}:Props) {
  const id=a.activeFolder!
  const title=a.fr?'Nom du groupe':'Group name'
  const node=page.containers?.find(c=>c.id===id)
  const name=a.group?.layer.folderName??node?.name??''
  return <input key={id+name} className="ss-container-name" aria-label={title} title={title}
    defaultValue={name} disabled={a.group?.locked} maxLength={60}
    onKeyDown={e=>{
      if(e.key==='Escape'||e.key==='Enter'){
        e.stopPropagation()
        e.preventDefault()
        if(e.key==='Escape')e.currentTarget.value=name
        e.currentTarget.blur()
      }
    }}
    onBlur={e=>{
      const value=e.currentTarget.value.trim()
      if(!value||value===name||!a.layerTools.updateGroup(id,value,node?.layout))e.currentTarget.value=name
    }}/>
}

export function ContainerLayout({a,page,label=true}:Props&{label?:boolean}) {
  const key=a.activeFolder!
  const node=page.containers?.find(c=>c.id===key)
  const name=a.group?.layer.folderName??node?.name
  const fr=a.fr
  const scale=a.pixelWidth/a.scene.w
  const t=(en:string,french:string)=>fr?french:en
  if(!name)return null
  return <div className="ss-container-layout" role="group" aria-label={fr?'Disposition automatique':'Auto layout'}>
    {label&&<span>{fr?'Disposition automatique':'Auto layout'}</span>}
    <div>
      {([[undefined,Folder,fr?'Libre':'Free'],['row',Columns2,fr?'Rangée':'Row'],['column',Rows2,fr?'Colonne':'Column']] as const)
        .map(([value,Icon,label])=><button key={label} className="pe-btn" type="button" aria-pressed={node?.layout===value}
          onClick={()=>a.layerTools.updateGroup(key,name,value)}><Icon/>{label}</button>)}
    </div>
    {node?.layout&&<section className="ss-flow-options">
      <label><span>{t('Preferred gap','Espacement souhaité')}</span>
        <Num text={t('Preferred gap (px)','Espacement souhaité (px)')} caption="px" min={0}
          max={Math.round(maxFlowGap*scale)} value={Math.round((node.gap??16)*scale)}
          change={n=>a.layerTools.updateGroup(key,name,node.layout,{gap:Math.min(maxFlowGap,Math.round(n/scale))})}/>
      </label>
      <label>{t('Cross-axis alignment','Alignement transversal')}
        <select aria-label={t('Cross-axis alignment','Alignement transversal')} value={node.align??'center'} onChange={e=>a.layerTools.updateGroup(key,name,node.layout,{align:e.target.value as FlowAlign})}>
          <option value="start">{node.layout==='row'?t('Top','Haut'):t('Left','Gauche')}</option>
          <option value="center">{t('Center','Centré')}</option>
          <option value="end">{node.layout==='row'?t('Bottom','Bas'):t('Right','Droite')}</option>
        </select>
      </label>
      <small>{t('The layout may reduce spacing and fit objects to the page when room is limited.','La disposition peut réduire les espaces et ajuster les objets si la place manque.')}</small>
      {a.group&&<button type="button" className="pe-btn" onClick={a.reflowGroup}>{t('Reflow contents','Réorganiser le contenu')}</button>}
    </section>}
  </div>
}

export function ParentPath({a,page}:Props){
  const path=containerPaths(page).get(a.activeFolder!)?.slice(0,-1)
  if(!path?.length)return null
  return <div className="ss-group-path">
    {path.map(parent=><button type="button" key={parent.id} title={parent.name}
      onClick={()=>a.selectGroup(a.scene.items.find(it=>inFolder(it.l,parent.id))?.l.id??'',parent.id)}>
      <ArrowUpLeft aria-hidden/><span>{parent.name}</span>
    </button>)}
  </div>
}

export function EmptyInspector({a,page,hide}:Props&{hide:()=>void}) {
  const id=a.activeFolder!,fr=a.fr
  const members=page.containers?.filter(c=>c.parent===id)??[]
  const title=fr?'Supprimer le groupe':'Delete group'
  return <GroupSections a={a} hide={hide} name={<ContainerName a={a} page={page}/>} empty={!members.length}
    path={<ParentPath a={a} page={page}/>}
    actions={<button type="button" className="pe-btn" title={title} aria-label={title}
      onClick={()=>a.layerTools.deleteGroup(id)}><Trash2/></button>}>
    <GroupSection tab="Layout" title={fr?'Disposition automatique':'Auto layout'} icon={LayoutPanelTop}
      keywords="auto layout row column free disposition automatique rangée colonne libre">
      <ContainerLayout a={a} page={page} label={false}/>
      <small>{fr?'Glissez des calques dans le groupe ou utilisez la barre d’outils.':'Drag layers into this group in Layers, or choose a tool above.'}</small>
    </GroupSection>
    {!!members.length&&<GroupSection tab="Content" title={fr?'Contenu':'Contents'} icon={Layers3}
      keywords={'children layers group calques groupe '+members.map(c=>c.name).join(' ')} detail={members.length}>
      <div className="pe-group-members">
        {members.map(c=><button key={c.id} type="button" onClick={()=>a.selectGroup('',c.id)}>
          <Folder/><span>{c.name}</span>
        </button>)}
      </div>
    </GroupSection>}
  </GroupSections>
}
