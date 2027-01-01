import {useState,type ReactNode} from 'react'
import { Layers,Plus } from 'lucide-react'
import type { EditorProps } from '../../app/types'
import type { Page } from '../projects/model'
import type { Layer } from '../layers/layers'
import type { useCanvas } from '../canvas/Canvas'
import { LayerCommands } from '../layers/LayerPanel'
import { LayerTree } from './LayerOutline'
import { PageOutline } from './SidePanels'
import { OutlineBar, type useOutlineSections } from './OutlineBar'
import {implicitBlankOutline} from './blankOutline'
import {FlatTabStrip} from '../../ui/FlatTabStrip'

type Props={
  x:EditorProps; page:Page; a:ReturnType<typeof useCanvas>
  sections:ReturnType<typeof useOutlineSections>
  select:(index:number)=>void; move:(from:number,to:number)=>void;commitOrder?:(pages:Page[],index:number)=>void
  search:string; query:(value:string)=>void
  change:(patch:Partial<Page>)=>void; done:(member?:Layer)=>void
  end?:ReactNode; children?:ReactNode; compactHeaders?:boolean
  canvasStructure?:{add:()=>void; onPages?:()=>void}
}

// Keep filtering, grouping, the divider and keyboard actions identical across
// modes. Only scene seeking, manuscript focus and trailing actions differ.
export function ProjectOutline({x,page,a,sections,select,move,search,query,change,done,end,children,canvasStructure,commitOrder,compactHeaders}:Props) {
  const {fr}=a
  const scene=!!x.inVideo
  const [reveal,setReveal]=useState('')
  const blank=!scene&&x.workflow==='design'&&x.p.contentType==='poster'&&implicitBlankOutline(page)
  const showSlots=blank&&(reveal===page.id||!!search.trim()||a.scene.items.some(({l})=>l.id===a.selection&&!!l.field))
  const blankEmpty=blank&&!showSlots
  const blankMessage=<div className="blank-outline-state" role="status">
    <Layers aria-hidden="true" size={24}/>
    <strong>{fr?'Page blanche':'Blank page'}</strong>
    <small>{fr?'Ajoutez du texte ou un média pour commencer.':'Add text or media to start.'}</small>
    <button type="button" onClick={()=>{setReveal(page.id);sections.layers.onExpand(true)}}>
      {fr?'Afficher les zones de rédaction':'Show writing slots'}
    </button>
  </div>
  const hint=scene?(fr?'Rechercher un calque':'Search scene layers'):(fr?'Rechercher dans les calques':'Search layers')
  const layers=<>
    <OutlineBar layers fr={fr} hideExpandedLabel={compactHeaders} label={fr?'Calques':'Layers'}
      count={blankEmpty?0:a.scene.items.filter(({l})=>l.kind!=='brand'||page.logo!=='none').length}
      searchLabel={hint} hint={hint} term={search} search={query} {...sections.layers}>
      <LayerCommands a={a}/>
    </OutlineBar>
    {sections.layers.expanded&&<div className="pe-tree">
      {blankEmpty?blankMessage:<>
        {blank&&!search.trim()&&<button type="button" className="blank-outline-hide" onClick={()=>{setReveal('');a.reset()}}>
          {fr?'Masquer les zones de rédaction vides':'Hide empty writing slots'}
        </button>}
        <LayerTree key={page.id} scene={scene} a={a} page={page} change={change} search={search} done={done}/>
      </>}
      {!search&&children}
    </div>}
  </>
  const structureLayers=!!canvasStructure&&sections.layers.expanded
  const showPages=()=>{
    if(structureLayers)canvasStructure?.onPages?.()
    sections.pages.onExpand(true)
    sections.layers.onExpand(false)
  }
  const showLayers=()=>{
    sections.layers.onExpand(true)
    sections.pages.onExpand(true)
  }
  return <>
    {canvasStructure&&<>
      <div data-panel-heading="true" className="canvas-structure-head">
        <b>Structure</b><span/>
        <button type="button" data-access="page.add" title={fr?'Nouvelle page':'New page'}
          aria-label={fr?'Ajouter une page dans la structure':'Add page in structure'}
          onClick={canvasStructure.add}><Plus/></button>
        {end}
      </div>
      <FlatTabStrip className="canvas-structure-tabs" label={fr?'Vues de la structure':'Structure views'}
        items={[
          {key:'pages',text:'Pages',label:fr?'Pages dans la structure':'Pages in structure'},
          {key:'layers',text:fr?'Calques':'Layers',label:fr?'Calques dans la structure':'Layers in structure'},
        ]} current={structureLayers?'layers':'pages'} select={key=>key==='layers'?showLayers():showPages()}/>
    </>}
    <PageOutline x={x} sections={sections} select={select} move={move} commitOrder={commitOrder}
      end={canvasStructure?undefined:end} canvasStructure={!!canvasStructure} currentOnly={structureLayers} hideExpandedLabel={compactHeaders}/>
    {canvasStructure&&!structureLayers&&blankEmpty&&blankMessage}
    {scene?<section className="ss-structure" data-expanded={sections.layers.expanded}
      aria-label={fr?'Calques de la scène':'Scene layers'}>{layers}</section>:(!canvasStructure||structureLayers)?layers:null}
  </>
}
