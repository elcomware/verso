import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,BookMarked,Boxes,Columns2,FolderPlus,FolderUp,Globe2,Images,Rows2,X} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import type {Project,Page} from '../projects/model'
import type {Layer} from '../layers/layers'
import type {LayerGroup} from '../layers/layerGroupGeometry'
import UsedParts from '../layers/UsedParts'
import {GraphicTools} from '../datagraphics/GraphicTools'
import {InsertBlocks} from './InsertBlocks'
import {VisualObjects} from './VisualObjects'
import './toolGallery.css'

export const galleries={
  'Text styles':['text','Text styles','Styles de texte'],
  Shapes:['shapes','Shapes','Formes'],
  Elements:['elements','Elements','Éléments'],
  Layouts:['layouts','Layouts','Disposition'],
  Graphics:['graphics','Graphics','Graphiques'],
  Reuse:['reuse','Reuse','Réutiliser'],
  Media:['media','Media','Médias'],
} as const
export type Gallery=keyof typeof galleries
export type GalleryKind=typeof galleries[Gallery][0]
type Props={
  name:Gallery;project:Project;page:Page;group?:LayerGroup;basic:ReactNode;photos?:ReactNode;close:()=>void
  media:(pick:(url:string)=>void)=>void;free:()=>void;browse:()=>void
  insert:(layers:Layer[],label:string,target?:Layer)=>void
  reuse:(layers:Layer[],selection:string,folder?:string,containers?:Page['containers'])=>void
  target?:string;clearTarget:()=>void;create:(flow?:'row'|'column')=>void
  saved:boolean;addText?:()=>void
}

// A gallery floats below its own command. The outline and inspector remain
// mounted and usable while the user picks a different destination.
export function ToolGallery({name,project,page,group,basic,photos,close,media,free,browse,insert,reuse,target,clearTarget,create,saved,addText}:Props) {
  const rights=usePolicy(),fr=project.locale==='fr'
  const [kind,en,french]=galleries[name]
  const title=fr?french:en
  const posterElements=kind==='elements'&&project.contentType==='poster'
  const [mine,choose]=useState(saved&&rights.can('assets.read'))
  const ref=useRef<HTMLDivElement>(null)
  const dismiss=useRef(close)
  dismiss.current=close
  useLayoutEffect(()=>{
    const box=ref.current!
    const root=box.closest('.pe-root')!
    const rail=root.querySelector<HTMLElement>('.sv-tools')!
    const trigger=rail.querySelector<HTMLButtonElement>('[data-gallery="'+kind+'"]')!
    const anchor=trigger?.offsetWidth?trigger:rail.querySelector<HTMLElement>('button[title="More"]')??rail
    // A gallery can also be opened from the floating or docked shortcuts.
    const opener=root.querySelector<HTMLButtonElement>('.sv-stage [data-gallery="'+kind+'"]:focus')??anchor
    const embedded=!!box.closest('.pe-layers')
    function place(){
      if(embedded)return
      const header=rail.getBoundingClientRect()
      const left=root.querySelector('.pe-layers')?.getBoundingClientRect().right??0
      const right=root.querySelector('.pe-inspect')?.getBoundingClientRect().left??innerWidth
      const above=header.top>innerHeight/2
      box.style.top=above?'auto':header.bottom+3+'px'
      box.style.bottom=above?innerHeight-header.top+3+'px':'auto'
      box.style.maxHeight=Math.max(100,(above?header.top:innerHeight-header.bottom)-10)+'px'
      const room=right-left>=box.offsetWidth+12
      const min=room?left+6:6,max=(room?right:innerWidth)-box.offsetWidth-6
      box.style.left=Math.max(min,Math.min(anchor.getBoundingClientRect().left,max))+'px'
    }
    function away(e:PointerEvent){
      const el=e.target as HTMLElement
      if(embedded||box.contains(el)||el.closest('.pe-layers,[data-gallery],dialog[open]'))return
      dismiss.current()
    }
    function key(e:KeyboardEvent){
      if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')){
        e.preventDefault()
        e.stopPropagation()
        dismiss.current()
        opener.focus({preventScroll:true})
      }
    }
    place()
    const observer=new ResizeObserver(place)
    observer.observe(box)
    observer.observe(rail)
    box.focus({preventScroll:true})
    window.addEventListener('resize',place)
    window.addEventListener('pointerdown',away,true)
    window.addEventListener('keydown',key,true)
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',place)
      window.removeEventListener('pointerdown',away,true)
      window.removeEventListener('keydown',key,true)
    }
  },[kind])
  return <div className="sv-gallery" role="dialog" aria-label={title} tabIndex={-1} ref={ref} data-kind={kind}
    onKeyDown={e=>{
      if((e.target as HTMLElement).closest('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return
      e.stopPropagation()
      if(!['ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
      e.preventDefault()
      const buttons=Array.from(ref.current!.querySelectorAll<HTMLButtonElement>('.sv-options button:enabled')).filter(button=>button.getClientRects().length)
      const index=buttons.indexOf(e.target as HTMLButtonElement)
      const next=e.key==='End'?buttons.length-1:e.key==='Home'?0:index+(e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1)
      buttons[(next+buttons.length)%buttons.length]?.focus()
    }}>
    <header><b>{title}</b><span>Page {project.pages.findIndex(p=>p.id===page.id)+1}{target?' › '+target:''}</span>
      {target&&<button data-access="action.editor.target_page_root" type="button" title={fr?'Cibler la page':'Target page root'} onClick={clearTarget}><FolderUp/></button>}
      <button type="button" title={fr?'Fermer':'Close'} onClick={close}><X/></button>
    </header>
    <div className="sv-options">
      {basic}
      {kind==='media'&&<>
        <button data-access="tool.media" type="button" onClick={browse}><Images/>{fr?'Médiathèque':'Media library'}</button>
        <button data-access="assets.online" type="button" onClick={free}><Globe2/>{fr?'Images libres':'Find free images'}</button>
        {photos}
      </>}
      {kind==='layouts'&&<div className="sv-container-types">
        <button data-access="layer.group" type="button" onClick={()=>create()}><FolderPlus/>{fr?'Groupe':'Group'}</button>
        <button data-access="action.editor.row" type="button" onClick={()=>create('row')}><Columns2/>{fr?'Rangée':'Row'}</button>
        <button data-access="action.editor.column" type="button" onClick={()=>create('column')}><Rows2/>{fr?'Colonne':'Column'}</button>
      </div>}
      {!posterElements&&(kind==='elements'||kind==='graphics')&&<GraphicTools page={page} fr={fr} charts={kind==='graphics'} insert={l=>insert([l],l.name!)}/>}
      <InsertBlocks fr={fr} view={kind} page={page} format={project.format} group={group}
        media={pick=>{close();media(pick)}} insert={insert} addText={addText} elementOverview={posterElements}/>
      {posterElements&&<details className="sv-semantic-elements">
        <summary>{fr?'Graphiques et blocs de diagramme':'Charts & diagram blocks'}</summary>
        <GraphicTools page={page} fr={fr} charts={false} insert={l=>insert([l],l.name!)}/>
      </details>}
      {kind==='graphics'&&<VisualObjects page={page} format={project.format} lang={project.locale}
        insert={added=>insert(added,added[0]?.folderName || (fr?'Graphique':'Graphic'))}/>}
      {kind==='reuse'&&<>
        <div className="sv-container-types">
          <button data-access="action.editor.used_in_this_design" type="button" aria-pressed={!mine} onClick={()=>choose(false)}><Boxes/>{fr?'Utilisés ici':'Used in this design'}</button>
          {rights.can('assets.read')&&<button data-access="action.editor.my_elements" type="button" aria-pressed={mine} onClick={()=>choose(true)}><BookMarked/>{fr?'Mes éléments':'My elements'}</button>}
        </div>
        <UsedParts view={mine?'saved':'used'} project={project} page={page} fr={fr} apply={reuse}/>
      </>}
    </div>
    <button type="button" className="gallery-back" onClick={close}>
      <ArrowLeft size={15}/>{fr?'Retour aux calques':'Back to layers'}
    </button>
  </div>
}
