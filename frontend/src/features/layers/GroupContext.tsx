import { useState } from 'react'
import { ArrowUpLeft, Columns2, Copy, Group, Rows2, Settings2 } from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { ColourShortcut } from '../canvas/SelectionColours'
import { useHints } from '../editor/OutlineBar'
import type { Format, Page } from '../projects/model'
import { containerPaths } from './containers'
import { inFolder, maxDepth } from './folderTree'
import { GridActions } from './LayoutProperties'
import { layoutSettings } from './gridSettings'

type Props={
  a:ReturnType<typeof useCanvas>; details:()=>void; inspectorOpen:boolean; page:Page
  format:Format; change:(patch:Partial<Page>)=>void
}

export function GroupContext({a,details,inspectorOpen,page,format,change}:Props) {
  const key=a.activeFolder!
  const path=containerPaths(page).get(key)
  const parent=path?.at(-2)
  const settings=a.group&&layoutSettings(page,key)
  const hints=useHints()
  const [error,warn]=useState('')
  const t=(en:string,fr:string)=>a.fr?fr:en
  const locked=a.layerTools.groupLocked(key)
  const title=t('Group properties','Propriétés du groupe')
  const label=t('Select parent group','Sélectionner le groupe parent')
  const copy=t('Copy selection','Copier la sélection')
  return <div className="ss-context-group ss-container-bar" role="toolbar"
    aria-label={t('Group actions','Actions du groupe')} {...hints.events}>
    {hints.tooltip}
    <Group aria-hidden/><b>{path?.at(-1)?.name}</b>
    {parent&&<button type="button" className="pe-btn" title={label} aria-label={label}
      onClick={()=>a.selectGroup(a.scene.items.find(it=>inFolder(it.l,parent.id))?.l.id??'',parent.id)}>
      <ArrowUpLeft aria-hidden/></button>}
    {settings?.grid?<GridActions settings={settings} fr={a.fr} format={format} page={page} locked={locked} warn={warn}
      commit={layers=>change({layers})}/>:!settings&&
      ([['row',Columns2,t('Add nested row','Ajouter une rangée imbriquée')],
        ['column',Rows2,t('Add nested column','Ajouter une colonne imbriquée')]] as const).map(([kind,Icon,text])=>(
        <button type="button" key={kind} className="pe-btn" title={text} aria-label={text}
          disabled={locked||(path?.length??0)>=maxDepth} onClick={()=>a.layerTools.newGroup(key,kind)}>
          <Icon aria-hidden/><span>{kind==='row'?t('Add row','Ajouter une rangée'):t('Add column','Ajouter une colonne')}</span>
        </button>
      ))}
    {a.group&&<ColourShortcut a={a} details={details}/>}
    {!inspectorOpen&&<button type="button" className="pe-btn" title={title} aria-label={title} onClick={details}>
      <Settings2 aria-hidden/><span>{t('Properties','Propriétés')}</span>
    </button>}
    {a.group&&<button type="button" className="pe-btn" title={copy} aria-label={copy} onClick={a.layerTools.copy}>
      <Copy aria-hidden/></button>}
    {error&&<div role="alert" className="ss-context-warning">{error}
      <button type="button" aria-label={t('Dismiss','Fermer')} onClick={()=>warn('')}>×</button>
    </div>}
  </div>
}
