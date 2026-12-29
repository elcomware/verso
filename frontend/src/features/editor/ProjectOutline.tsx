import type { ReactNode } from 'react'
import type { EditorProps } from '../../app/types'
import type { Page } from '../projects/model'
import type { Layer } from '../layers/layers'
import type { useCanvas } from '../canvas/Canvas'
import { LayerCommands } from '../layers/LayerPanel'
import { LayerTree } from './LayerOutline'
import { PageOutline } from './SidePanels'
import { OutlineBar, type useOutlineSections } from './OutlineBar'

type Props={
  x:EditorProps; page:Page; a:ReturnType<typeof useCanvas>
  sections:ReturnType<typeof useOutlineSections>
  select:(index:number)=>void; move:(from:number,to:number)=>void
  search:string; query:(value:string)=>void
  change:(patch:Partial<Page>)=>void; done:(member?:Layer)=>void
  end?:ReactNode; children?:ReactNode
}

// Keep filtering, grouping, the divider and keyboard actions identical across
// modes. Only scene seeking, manuscript focus and trailing actions differ.
export function ProjectOutline({x,page,a,sections,select,move,search,query,change,done,end,children}:Props) {
  const {fr}=a
  const scene=!!x.inVideo
  const hint=scene?(fr?'Rechercher un calque':'Search scene layers'):(fr?'Rechercher dans les calques':'Search layers')
  const layers=<>
    <OutlineBar layers fr={fr} label={fr?'Calques':'Layers'}
      count={a.scene.items.filter(({l})=>l.kind!=='brand'||page.logo!=='none').length}
      searchLabel={hint} hint={hint} term={search} search={query} {...sections.layers}>
      <LayerCommands a={a}/>
    </OutlineBar>
    {sections.layers.expanded&&<div className="pe-tree">
      <LayerTree key={page.id} scene={scene} a={a} page={page} change={change} search={search} done={done}/>
      {!search&&children}
    </div>}
  </>
  return <>
    <PageOutline x={x} sections={sections} select={select} move={move} end={end}/>
    {scene?<section className="ss-structure" data-expanded={sections.layers.expanded}
      aria-label={fr?'Calques de la scène':'Scene layers'}>{layers}</section>:layers}
  </>
}
