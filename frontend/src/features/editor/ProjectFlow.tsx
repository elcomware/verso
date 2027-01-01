import { InspectorFold, revealSetting } from './InspectorFold'
import { usePreviewIdentity } from '../publishing/PreviewIdentity'
import type { Piece } from '../planner/socialSchedule'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Plus, Bold, CaseUpper, CaseLower, Check, ClipboardType, CodeXml,
  CopyPlus, CalendarClock, Scan, ChevronLeft, ChevronRight, ChevronDown, Smartphone, Monitor, Laptop, Tablet, FileText, FilePlus2, Film, Highlighter, Images, Italic, Layers,
  LetterText, ListTree, Languages, MessageSquareText, Package, Settings2, Strikethrough, Trash2,
  Underline, X, LockKeyhole, Image, Files, NotebookText } from 'lucide-react'
import type { Brand } from '../brand/brand'
import { pageForSize, sharedPatch } from '../projects/copyVariants'
import { Inline, type RangePair } from '../canvas/Inline'
import { content, inkAt, mark, revise, stack, letterCase, validTextRuns, type Layer, type Emphasis } from '../layers/layers'
import { blankPage, clonePage, formatInfo, type Project, type Page } from '../projects/model'
import { targetOf } from '../publishing/placement'
import { channelFor, channels } from '../publishing/copy'
import { ProviderMark } from '../../ui/ProviderMark'
import { SocialPost, type PostPreviewDevice } from '../publishing/SocialPost'
import { PublishMovie } from '../publishing/PublishMovie'
import { CarouselExport } from '../export/CarouselExport'
import { prepareWatermark } from '../export/watermark'
import { prepareMarks } from '../brand/legacyMarks'
import { paint } from '../rendering/render'
import '../publishing/publication.css'
import { useCanvas } from '../canvas/Canvas'
import { flowPatch } from '../layers/containerFlow'
import { ProjectOutline } from './ProjectOutline'
import { useOutlineSections } from './OutlineBar'
import { useNarrowTools, useWorkspaceToolsRail } from './useNarrowTools'
import { InlineInsert } from '../articles/InlineInsert'
import { labels } from '../articles/ArticleElements'
import { writingKinds, writingLayer, type WritingKind } from './writingBlocks'
import { posterVisualLayers, writingDivider } from './posterManuscript'
import { makeTable, writingTable, WritingTable } from './WritingTable'
import { WritingInspector } from './WritingInspector'
import type { LetterCase } from '../typography/richStyle'
import './manuscript.css'
import './captionStudio.css'

import { Preview } from '../rendering/Preview'
import { usePolicy } from '../../app/Policy'
import { EditorHead, Popup, Tool } from '../canvas/CanvasView'
import { PostCopy } from '../publishing/PostCopy'
import { BuildFromText } from '../creation/Guided'
import type { EditorProps } from '../../app/types'
import { Grip, reorder, useEditorTarget } from './SidePanels'
import { Command, Group, Ribbon } from './Workflow'

function usePage(x:EditorProps) {
  const {p}=x,fr=p.locale==='fr',i=Math.min(x.i,p.pages.length-1),master=p.pages[i]
  const page=pageForSize(master,p.format)
  const t=(en:string,french:string)=>fr?french:en
  function patch(doc:Partial<Page>,session?:symbol,at=i) {
    x.edit({pages:p.pages.map((g,n)=>at===n?{...g,...doc}:g)},true,session)
  }
  function move(from:number,to:number) {
    const {pages,index}=reorder(p.pages,i,from,to)
    x.edit({pages})
    x.select(index)
  }
  return {p,fr,i,master,page,t,patch,move}
}

function Artwork({x,index=x.i}:{x:EditorProps;index?:number}) {
  const page=x.p.pages[index] || x.p.pages[0]
  const [width,height]=formatInfo(x.p.format)
  return <div className="sv-proof" style={{aspectRatio:width+'/'+height}}>
    <Preview p={page} format={x.p.format} lang={x.p.locale} scale={Math.min(1,680/Math.max(width,height))}/>
  </div>
}

function useFlowLayers(x:EditorProps,page:Page,i:number,closePanel:()=>void,writing=false) {
  const {p}=x,lang=p.locale
  function changeAt(n:number,doc:Partial<Page>,remember=true,step?:symbol) {
    const master=p.pages[n]
    const pg=pageForSize(master,p.format)
    const next=sharedPatch(master,p.format,flowPatch(pg,doc,p.format,lang))
    x.edit({pages:p.pages.map((g,k)=>n===k?{...g,...next}:g)},remember,step)
  }
  const change=(doc:Partial<Page>,remember=true,step?:symbol)=>changeAt(i,doc,remember,step)
  // Share the layer engine and target with Design. Its board shortcuts stay
  // inactive here so Delete, Enter and arrows always belong to the writer.
  const a=useCanvas({p:page,lang,format:p.format,platform:targetOf(p),change,
    cancelEdit:x.cancelEdit??x.undo,closePanel,notify:x.notify,inactive:true})
  useEditorTarget(x,page,a,writing)
  return {a,change,changeAt}
}

function FlowOutline({close,...props}:React.ComponentProps<typeof ProjectOutline>&{close:()=>void}) {
  const fr=props.a.fr
  return <>
    <section className="sv-outline pe-layers">
      <button type="button" className="sv-close" onClick={close}><X/>{fr?'Fermer':'Close'}</button>
      <ProjectOutline {...props}/>
    </section>
    <Grip side="outline" fr={fr}/>
  </>
}

type ViewMode='pages'|'continuous'|'source'
type ManuscriptProps={ x:EditorProps; plan:()=>void; openDoc:(doc:Project)=>void; brand?:Brand|null }
export function Manuscript({x,plan,openDoc,brand}:ManuscriptProps) {
  const {p,fr,i,page,t,move}=usePage(x)
  const lang=p.locale
  const wideTools=useWorkspaceToolsRail()
  const policy=usePolicy()
  const sheets=useRef<HTMLDivElement>(null)
  const [panel,show]=useState('')
  const [modal,dialog]=useState('')
  const [layout,view]=useState<ViewMode>('pages')
  const [range,selectRange]=useState<RangePair>([0,0])
  const [anchor,menu]=useState<HTMLElement>()
  const [search,query]=useState('')
  const sections=useOutlineSections(useNarrowTools()==='phone','pages')
  const video=p.videoProject||p.contentType==='video'
  const session=useRef(Symbol())
  const blocks=(g:Page)=>stack(g).filter(l=>l.kind==='text'&&!l.hidden)
  const text=blocks(page)
  const {a,change,changeAt}=useFlowLayers(x,page,i,()=>show(''),true)
  const selected=stack(page).find(l=>l.id===a.selection)
  const layer=selected?.kind==='text'&&!a.activeFolder?selected:undefined
  const value=layer?content(page,layer,lang):''
  const from=Math.min(range[0],value.length),to=Math.min(range[1],value.length)
  const style=layer?inkAt(layer,lang,from):{}
  const blocked=!layer||!!layer.locked||!!layer.hidden||layout==='source'
  useLayoutEffect(()=>{
    session.current=Symbol()
    selectRange([0,0])
  },[page.id,a.selection,a.activeFolder,lang,layout])
  const label=(l:Layer)=>({
    title:t('Headline','Titre'),label:t('Eyebrow','Surtitre'),body:t('Supporting text','Corps du texte'),footer:t('Footer','Pied de page'),
  })[l.field!]||l.name||labels.paragraph[+fr]
  function start(n:number,l:Layer) {
    if(i!==n)x.select(n)
    if(i!==n||a.selection!==l.id||a.activeFolder)a.selectMember(l.id)
    if(x.target)x.target.current={key:JSON.stringify([x.workspaceKey,p.id,p.pages[n].id]),layer:l.id}
  }
  function jump(n:number,l?:Layer) {
    if(l)start(n,l)
    else x.select(n)
    show('')
    requestAnimationFrame(()=>{
      const pg=sheets.current?.querySelector<HTMLElement>('[data-sheet="'+n+'"]')
      const field=l&&pg?.querySelector<HTMLElement>('[data-block="'+CSS.escape(l.id)+'"]')
      // Selecting a backdrop through the real outline reveals its named
      // Design row before scrolling/focusing, without changing saved layers.
      const disclosure=field?.closest<HTMLDetailsElement>('.sv-design-layers')
      if(disclosure)disclosure.open=true
      ;(field??pg)?.scrollIntoView({block:field?'center':'start',inline:'nearest'})
      const input=field?.matches('textarea,button')?field:field?.querySelector<HTMLElement>('[role=textbox],textarea')
      input?.focus({preventScroll:true})
      if(input?.isContentEditable&&/^(•|1\.) $/.test(input.textContent??'')){
        getSelection()?.selectAllChildren(input)
        getSelection()?.collapseToEnd()
      }
    })
  }
  function saveText(n:number,l:Layer,raw:string) {
    if(l.locked)return
    const pg=pageForSize(p.pages[n],p.format)
    const next=revise(pg,l,lang,raw)
    const runs=next.layers?.find(candidate=>candidate.id===l.id)?.runs?.[lang]
    if(runs&&!validTextRuns(runs,raw))return x.notify(t('Simplify the formatting of this paragraph.','Simplifiez la mise en forme de ce paragraphe.'))
    changeAt(n,next,true,session.current)
  }
  function emphasize(props:Emphasis) {
    if(blocked||!layer)return
    const next=mark(layer,lang,value.length,from,to,props)
    if(!validTextRuns(next.runs?.[lang]??[],value))return x.notify(t('Too many text styles','Trop de styles de texte'))
    if(from===to&&props.typeface) a.patch({face:props.typeface,runs:next.runs})
    else a.patch(next)
  }
  function toggle(key:'bold'|'italic'|'underline'|'strike') {
    emphasize({[key]:!(style[key]??(key==='bold'&&layer?.field==='title'))})
  }
  function casing(mode:LetterCase) {
    if(blocked||!layer)return
    const result=letterCase(page,layer,lang,from,to,mode)
    if(result){change(result.patch);selectRange([from,result.end])}
  }
  function addPage(copy=false) {
    if(!policy.requireAccess(copy?'page.copy':'page.add'))return
    if(p.pages.length>=policy.pages)return x.notify(t('Page limit reached','Limite de pages atteinte'))
    const pages=p.pages.slice()
    pages.splice(i+1,0,copy?clonePage(p.pages[i]):blankPage(page.brand))
    x.edit({pages})
    jump(i+1)
  }
  function insert(kind:WritingKind) {
    if(!policy.requireAccess('block.'+kind))return
    menu(undefined)
    if(kind==='pagebreak')return addPage()
    const name=labels[kind][+fr]
    function add(items:Layer[]) {
      if(!a.insertLayers(items,name))return
      query('')
      jump(i,items[0])
    }
    if(kind==='table')return add(makeTable(page,p.format,fr))
    if(kind==='image')return x.media(photo=>add([writingLayer(kind,name,page,a.scene,photo)]),'Layer')
    add([writingLayer(kind,name,page,a.scene)])
  }
  function removePage() {
    if(p.pages.length===1)return
    x.edit({pages:p.pages.filter((_,n)=>n!==i)})
    jump(Math.min(i,p.pages.length-2))
    dialog('')
  }
  const words=(g:Page)=>blocks(g).map(l=>content(g,l,lang)).join(' ').trim().split(/\s+/).filter(Boolean).length
  const close=()=>dialog('')
  const fp=(e:React.MouseEvent)=>e.preventDefault()
  const body=(
    <div ref={sheets} className="sv-papers">
      {p.pages.map((g,n)=>{
        if(layout!=='continuous'&&n!==i)return null
        const doc=pageForSize(g,p.format)
        const seenTables=new Set<string>()
        const visual=p.contentType==='poster'?posterVisualLayers(doc,labels.divider):[]
        const visualIds=new Set(visual.map(l=>l.id))
        return <article key={g.id+lang} className="sv-paper" data-sheet={n} aria-current={n===i?'page':undefined}
          onClick={()=>{if(n!==i)x.select(n)}}>
          <div className="sv-paper-top"><span>{p.name}</span><span>{String(n+1).padStart(2,'0')} / {String(p.pages.length).padStart(2,'0')}</span></div>
          {!!visual.length&&<details className="sv-design-layers">
            <summary><Layers aria-hidden/><span>{t('Design layers','Calques de création')}</span><small>{visual.length}</small><ChevronDown aria-hidden/></summary>
            <div className="sv-design-layer-list">
              {visual.map(l=>{
                const name=l.name||({image:t('Image','Image'),brand:t('Logo','Logo'),box:t('Rectangle','Rectangle'),ellipse:t('Ellipse','Ellipse'),line:t('Line','Trait'),element:t('Object','Objet')} as Partial<Record<Layer['kind'],string>>)[l.kind]||t('Object','Objet')
                return <button key={l.id} type="button" data-block={l.id} aria-label={name}
                  aria-pressed={n===i&&selected?.id===l.id} onClick={()=>start(n,l)}>
                  {l.kind==='image'?<img loading="lazy" alt="" src={l.photo}/>:<Layers aria-hidden/>}
                  <span>{name}</span>{l.locked&&<LockKeyhole aria-label={t('Locked','Verrouillé')}/>}
                </button>
              })}
            </div>
          </details>}
          {stack(doc).filter(l=>!l.hidden&&!visualIds.has(l.id)).map(l=>{
            if(l.folderId&&seenTables.has(l.folderId))return null
            const table=layout==='source'?undefined:writingTable(doc,l)
            if(table) {
              seenTables.add(table.folder)
              return <div key={table.folder} className="sv-field" data-current={n===i&&table.folder===selected?.folderId}>
                <div className="sv-field-name">{labels.table[+fr]}</div>
                <WritingTable sheet range={range} setRange={selectRange} formatKey={toggle} cancel={step=>x.cancelEdit?.(step)} finish={x.canvas} page={doc} selected={n===i&&selected?.folderId===table.folder?selected:l} format={p.format} fr={fr} notify={x.notify}
                  select={id=>start(n,stack(doc).find(o=>o.id===id)!)}
                  change={(d,record,step)=>changeAt(n,d,record,step)}/>
              </div>
            }
            if(l.kind==='image')return <div className="sv-field" key={l.id} data-current={n===i&&selected?.id===l.id}>
              <div className="sv-field-name">{l.locked&&<LockKeyhole/>}{l.name||'Image'}</div>
              <button type="button" data-block={l.id} className="sv-draft-image"
                aria-label={l.name||'Image'} aria-pressed={n===i&&selected?.id===l.id}
                onClick={()=>start(n,l)}><img loading="lazy" alt="" src={l.photo}/></button>
            </div>
            if(writingDivider(l,labels.divider))return <button key={l.id} type="button" className="sv-draft-divider"
              aria-label={l.name||labels.divider[+fr]} data-block={l.id} aria-pressed={n===i&&selected?.id===l.id} onClick={()=>start(n,l)}><hr/></button>
            if(l.kind!=='text')return null
            const raw=content(doc,l,lang)
            const name=label(l),heading=l.field==='title'
            return <div key={l.id} data-block={l.id} data-field={l.field} className="sv-field"
              data-current={n===i&&layer?.id===l.id}>
              <div className="sv-field-name">{l.locked&&<LockKeyhole/>}{name}</div>
              {layout==='source'?<textarea spellCheck={false} aria-label={name} rows={Math.min(20,Math.max(2,raw.split('\n').length))}
                value={raw} readOnly={l.locked} maxLength={4000} onFocus={()=>start(n,l)} onChange={e=>saveText(n,l,e.target.value)}/>
                :<Inline item={{raw,l,ink:'inherit',bold:heading,face:l.face??'Inter',size:16,leading:1.5,tracking:0,align:l.align??'left'}}
                   manuscript={{label:name,locked:l.locked,activate:()=>start(n,l),preserveInk:!!(l.ink&&l.textBackground),placeholder:heading?t('Give this page a title','Donnez un titre à votre page'):
                     l.field==='label'?t('Section or series name','Rubrique ou collection'):
                     l.field==='footer'?t('Add a credit or call to action','Crédit ou appel à l’action'):t('Start writing…','Commencez à écrire…')}}
                   lang={lang} range={range} setRange={selectRange} write={str=>saveText(n,l,str)}
                   finish={()=>x.canvas()} cancel={()=>x.cancelEdit?.(session.current)} format={toggle}/>}
            </div>
          })}
          {!blocks(doc).length&&<button type="button" onClick={()=>{if(i===n)insert('paragraph');else jump(n)}}>{n===i?t('Add a paragraph','Ajouter un paragraphe'):t('Select this page','Sélectionner cette page')}</button>}
          {n===i&&<button data-access="tool.blocks" className="sv-add-block" type="button" onClick={e=>menu(e.currentTarget)}><Plus/>{t('Insert block','Insérer un bloc')}</button>}
          <footer>{words(doc)} {t('words','mots')} · {lang.toUpperCase()}</footer>
        </article>
      })}
    </div>
  )
  const views=([['pages',NotebookText,t('Page','Page'),t('Page','Page')],
    ['continuous',Files,t('Continuous','En continu'),t('Flow','Continu')],
    ['source',CodeXml,t('Source','Source'),t('Text only','Texte brut')]] as const)
  const chooseView=(mode:ViewMode)=>{view(mode);jump(i)}
  const writeTools=wideTools&&<div className="sv-aids" data-context-rail="true" role="group" aria-label={t('Document view','Affichage')}>
    {views.map(([mode,icon,name,short])=><Tool key={mode} access={'view.'+mode} title={name}
      hint={mode==='source'?t('Edit plain text without formatting','Modifier le texte sans mise en forme'):name}
      icon={icon} active={layout===mode} run={()=>chooseView(mode)}>{short}</Tool>)}
  </div>
  return <div className="pe-root sv-workspace sv-flow sv-write">
    <EditorHead x={x} preview={()=>dialog('preview')} workspaceTools={writeTools}/>
    <Ribbon name={t('Writing tools','Outils de rédaction')} fr={fr}>
      <Group label={t('Draft','Brouillon')}>
        <Command access="tool.fromText" label={t('Build from text','Créer à partir de texte')} icon={ClipboardType} onClick={()=>dialog('build')}/>
        <Command access="page.add" label={t('New page','Nouvelle page')} icon={FilePlus2} onClick={()=>addPage()}/>
        <Command access="block.paragraph" label={t('Paragraph','Paragraphe')} icon={LetterText} onClick={()=>insert('paragraph')}/>
        <Command access="tool.blocks" label={t('Insert block','Insérer un bloc')} icon={Plus} onClick={e=>menu(e.currentTarget)}/>
      </Group>
      <Group label={t('Text','Texte')}>
        {([['bold',Bold,t('Bold','Gras')],['italic',Italic,t('Italic','Italique')],['underline',Underline,t('Underline','Souligner')],['strike',Strikethrough,t('Strike','Barrer')]] as const).map(([key,icon,name])=>
          <Command key={key} access={'layer.'+key} label={name} disabled={blocked} icon={icon} active={style[key]??(key==='bold'&&layer?.field==='title')} onMouseDown={fp} onClick={()=>toggle(key)}/>)}
        <Command access="layer.highlight" label={t('Highlight','Surligner')} icon={Highlighter} disabled={blocked} active={!!style.highlight} onMouseDown={fp}
          onClick={()=>emphasize({highlight:style.highlight?undefined:'#f7dd8e'})}/>
        <Command access="layer.uppercase" label={t('Uppercase','Majuscules')} icon={CaseUpper} disabled={blocked} onMouseDown={fp} onClick={()=>casing('upper')}/>
        <Command access="layer.lowercase" label={t('Lowercase','Minuscules')} icon={CaseLower} disabled={blocked} onMouseDown={fp} onClick={()=>casing('lower')}/>
      </Group>
      {!wideTools&&<Group label={t('Document view','Affichage')}>
        {views.map(([mode,icon,name])=>
          <Command key={mode} access={'view.'+mode} label={name} icon={icon} active={layout===mode} onClick={()=>chooseView(mode)}/>)}
      </Group>}
      <Group label={t('Pages','Pages')}>
        <Command access="page.copy" label={t('Duplicate','Dupliquer')} icon={CopyPlus} onClick={()=>addPage(true)}/>
        <Command label={t('Delete','Supprimer')} icon={Trash2} disabled={p.pages.length<2} onClick={()=>dialog('delete')}/>
      </Group>
    </Ribbon>
    <MobilePanels fr={fr} panel={panel} show={show}/>
    <div className="pe-work sv-flow-grid" data-panel={panel}>
      <FlowOutline x={x} page={page} a={a} sections={sections} move={move} select={jump}
        search={search} query={query} change={change} close={()=>show('')}
        done={l=>{if(l&&!l.hidden)jump(i,l);else show('')}}/>
      {body}
      <Grip side="inspector" fr={fr}/>
      <aside className="sv-inspector">
        <button type="button" className="sv-close" onClick={()=>show('')}><X/>{t('Close','Fermer')}</button>
        <h3 className="sv-property-caption"><Settings2/>{t('Inspector','Propriétés')}<span>{video?t('Scene','Scène'):'Page'} {i+1} / {p.pages.length}</span></h3>
        <InspectorFold className="sv-writing-meta" title={t('Language & counts','Langue et statistiques')} icon={Languages} summary={lang.toUpperCase()}>
          <label>{t('Language','Langue')}<select value={lang} onChange={e=>{x.edit({locale:e.target.value as 'en'|'fr'});selectRange([0,0])}}>
            <option value="en">English</option><option value="fr">Français</option>
          </select></label>
          <dl><div><dt>{t('Words','Mots')}</dt><dd>{words(page)}</dd></div>
            <div><dt>{t('Characters','Caractères')}</dt><dd>{text.reduce((n,l)=>n+Array.from(content(page,l,lang)).length,0)}</dd></div>
          </dl>
        </InspectorFold>
        <WritingInspector a={a} page={page} x={x} selected={selected} label={label} style={style}
          range={from!==to} setRange={selectRange} emphasize={emphasize} casing={casing} source={layout==='source'}
          add={()=>insert('paragraph')} returnToPage={()=>view('pages')} change={change}/>
        <InspectorFold title={t('Design preview','Aperçu du visuel')} icon={Scan} summary={formatInfo(p.format).slice(0,2).join(' × ')+' px'}>
          <button className="sv-proof-link" onClick={x.canvas} title={t('Open Design','Ouvrir Création')}><Artwork x={x}/></button>
          <button type="button" className="sv-edit-mode" onClick={x.canvas}>{t('Edit in Design','Modifier dans Création')}<ChevronRight/></button>
        </InspectorFold>
      </aside>
    </div>
    {anchor&&<InlineInsert anchor={anchor} fr={fr} kinds={writingKinds} choose={kind=>{
      if(writingKinds.some(k=>k===kind))insert(kind as WritingKind)
    }} close={restore=>{menu(undefined);if(restore)anchor.focus()}}/>}
    {modal==='build'&&<BuildFromText startingDraft={p.pages.map(g=>{
      const doc=pageForSize(g,p.format)
      const copy=blocks(doc).filter(l=>l.field!=='label'&&l.field!=='footer'&&l.name!=='Page-number')
      return copy.map(l=>content(doc,l,lang).trim().replace(/\n{2,}/g,'\n')).filter(Boolean).join('\n')
    }).filter(Boolean).join('\n\n')||undefined} close={close} open={doc=>{close();openDoc(doc)}} currentPlan={x.currentPlan} plan={plan} templates={()=>{close();x.openTool("Templates")}}
      media={fn=>x.media(fn)} workspace={x.workspaceKey} brand={brand}/>}
    {modal==='preview'&&<Popup title={t('Design preview','Aperçu du visuel')} close={close}><Artwork x={x}/></Popup>}
    {modal==='delete'&&<Popup title={t('Delete page','Supprimer la page')+' '+(i+1)+'?'} close={close}>
      <button type="button" className="pe-btn black" onClick={removePage}>{t('Delete page','Supprimer la page')}</button></Popup>}
  </div>
}

function MobilePanels({fr,panel,show}:{fr:boolean;panel:string;show:(v:string)=>void}) {
  return <div className="sv-panes">
    <button type="button" aria-pressed={panel==='inspector'} onClick={()=>show(panel==='inspector'?'':'inspector')}><Settings2/>{fr?'Propriétés':'Inspector'}</button>
    <button type="button" aria-pressed={panel==='outline'} onClick={()=>show(panel==='outline'?'':'outline')}><ListTree/>{fr?'Plan':'Outline'}</button>
  </div>
}

// Paint at display resolution, including export marks. Caption changes are not
// image changes. Defer the work while typing to avoid decoding on each key.
function PostArtwork({x,index,artwork:p}:{x:EditorProps;index:number;artwork:Project}) {
  const {currentPlan}=x
  const [width,height]=formatInfo(p.format)
  const canvas=useRef<HTMLCanvasElement>(null)
  const [error,report]=useState('')
  const page=pageForSize(x.p.pages[index],p.format)
  useEffect(()=>{
    const target=canvas.current!
    let live=true
    const task=setTimeout(async()=>{
      const buffer=document.createElement('canvas')
      try {
        const [doc,mark]=await Promise.all([prepareMarks(p,index),prepareWatermark(currentPlan,p.id)])
        if(!live)return
        const crowded=await paint(buffer,doc.pages[index],doc.format,doc.locale,Math.min(1,960/Math.max(width,height)))
        if(!live)return
        mark(buffer)
        if(target.width!==buffer.width)target.width=buffer.width
        if(target.height!==buffer.height)target.height=buffer.height
        target.getContext('2d')!.drawImage(buffer,0,0)
        target.dataset.painted='true'
        report(crowded?(p.locale==='fr'?'Vérifiez le texte avant l’export.':'Check text fit before export.'):'')
      } catch {
        if(live){ target.width=0;report(p.locale==='fr'?'Aperçu indisponible. Vérifiez les médias.':'Check the media to preview this page.') }
      } finally { buffer.width=0 }
    },target.dataset.painted?90:0)
    return ()=>{live=false;clearTimeout(task)}
  },[p.pages[index],p.locale,p.format,currentPlan,p.id,index])
  useEffect(()=>{const mounted=canvas.current;return ()=>{if(mounted)mounted.width=0}},[])
  return <div className="sv-proof" style={{aspectRatio:width+'/'+height}}>
    <canvas ref={canvas} role="img" aria-label={page[p.locale].alt||page[p.locale].title||p.name} style={{aspectRatio:width+'/'+height}}/>
    {error&&<span className="svp-error" role="alert">{error}</span>}
  </div>
}

// A typed post caption does not change a frame of the film. Keep the
// playback object stable through those edits, including language overrides.
function sameMovie(a:Project,b:Project) {
  if(a.id!==b.id||a.format!==b.format||a.locale!==b.locale||
    a.masterGain!==b.masterGain||a.captions!==b.captions||a.captionsFr!==b.captionsFr||a.pages.length!==b.pages.length)return false
  return a.pages.every((first,index)=>{
    const second=b.pages[index]
    if(first===second)return true
    for(const key of new Set([...Object.keys(first),...Object.keys(second)] as (keyof Page)[])){
      if(['en','fr','channelCaptions','copyOverrides'].includes(key))continue
      if(first[key]!==second[key])return false
    }
    const left=pageForSize(first,a.format),right=pageForSize(second,b.format)
    return (['label','title','body','footer'] as const).every(key=>
      left[a.locale][key]===right[b.locale][key] &&
      first.copyOverrides?.[a.format]?.[a.locale]?.[key]?.runs===second.copyOverrides?.[b.format]?.[b.locale]?.[key]?.runs)
  })
}

// Snapchat is a local preview with a manual export. It has no publishing route,
// so the plan catalogue has no key for it and a lookup would lock it everywhere.
const networkAccess=(id:string)=>id==='snapchat'?undefined:'network.'+id

export function Publication({x}:{x:EditorProps}) {
  const {p,i,page,fr,t,move,patch,master}=usePage(x)
  const [panel,show]=useState('')
  const [preview,review]=useState(false)
  const [w,h]=formatInfo(p.format)
  const destination=targetOf(p)
  const [chosen,choose]=useState<{target:string;id:string}>()
  const network=chosen?.target===destination?chosen.id:channelFor(destination)?.id??'linkedin'
  const [specific,customise]=useState<boolean>()
  const [captionStudio,setCaptionStudio]=useState(false)
  const [exportPages,setExportPages]=useState(false)
  const film=useRef(p)
  if(!sameMovie(film.current,p))film.current=p
  const [fit,fitPost]=useState(true)
  const holder=useRef<HTMLDivElement>(null)
  const [device,setDevice]=useState<PostPreviewDevice>('desktop')
  useLayoutEffect(()=>{
    const box=holder.current,stage=box?.closest<HTMLElement>('.sv-papers')
    const content=box?.querySelector<HTMLElement>('.sv-social')
    if(!box||!content||!stage||!fit)return
    const resize=()=>{
      const style=getComputedStyle(stage)
      const tools=(box.parentElement?.offsetHeight??box.offsetHeight)-box.offsetHeight
      const available=stage.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-tools-2
      const scale=window.innerWidth<1101?1:
        Math.min(1,Math.max(.6,Math.floor(available/Math.max(content.offsetHeight,1)*100)/100))
      box.style.setProperty('--fit-post',String(scale))
    }
    const watch=new ResizeObserver(resize)
    watch.observe(stage)
    watch.observe(content)
    for (const control of box.parentElement?.children??[]) if(control!==box)watch.observe(control)
    resize()
    return ()=>{watch.disconnect();box.style.removeProperty('--fit-post')}
  },[preview,fit,network,captionStudio,device])
  const rights=usePolicy()
  const video=rights.enabled('video')
  const [requestedMode,modeChange]=useState(()=>{
    if(video&&(p.videoProject||p.contentType==='video'||p.pages.some(pg=>pg.timing?.source)))return 'movie'
    if(p.contentType==='carousel')return 'album'
    // A blank post can gain animation in Design or Video without changing its type.
    const animated=p.pages.some(({timing,layers})=>
      timing?.keys.length||timing?.dissolve||(timing&&timing.effect!=='Still'&&timing.effect!=='None')||
      layers?.some(({hidden,entrance,motion})=>!hidden&&(entrance||
        (motion?.interactionType&&motion.interactionType!=='show')||
        (motion?.exitEffect&&motion.exitEffect!=='none')||
        (motion?.cameraAction&&motion.cameraAction!=='hold'))))
    return video&&animated?'movie':'page'
  })
  const mode=(requestedMode==='movie'&&!video)||(requestedMode==='album'&&p.pages.length<2)?'page':requestedMode
  // A carousel has one post caption, but each slide has its own image description.
  // Keep the caption source while paging through the post, including after reordering.
  const [slide,turn]=useState<string>()
  const index=mode==='album'&&slide?p.pages.findIndex(pg=>pg.id===slide):-1
  const sheet=index<0?i:index
  const layerPage=pageForSize(p.pages[sheet],p.format)
  const {a,change}=useFlowLayers(x,layerPage,sheet,()=>show(''))
  const sections=useOutlineSections(useNarrowTools()==='phone','pages')
  const [search,query]=useState('')
  // A carousel's visible slide can differ from the post caption's source.
  // Open the selected artwork on its own page without moving the caption.
  function openLayer(action:()=>void) {
    if(sheet!==i)x.select(sheet)
    action()
  }
  const channel=channelFor(network)!
  const variant=master.channelCaptions?.[p.locale]?.[channel.id]
  const version=(specific??(variant!==undefined))?network:''
  const caption=variant??page[p.locale].caption
  const title=page[p.locale].title
  const alt=pageForSize(p.pages[sheet],p.format)[p.locale].alt
  const manual=!x.queueAvailable||network==='snapchat'||mode!=='page'
  const [formats,setFormats]=useState<Record<string,Piece[]|undefined>>({})
  const copyId=[p.id,master.id,p.locale,version||p.format].join('/')
  const {profile,selector}=usePreviewIdentity(x.workspaceKey||x.organisationName||'',network,fr)
  const liveId=variant===undefined?copyId:[p.id,master.id,p.locale,network].join('/')
  const openPlanner=()=>x.scheduleFor?x.scheduleFor(network,formats[liveId],profile?.id):x.schedule()
  function selectNetwork(id:string) {
    choose({target:destination,id})
    customise(true)
  }
  const author=x.organisationName||page.brand?.name
  const jump=(n:number)=>{x.select(n);show('');turn(undefined)}
  const focusText=(label:string)=>{
    if(matchMedia('(max-width:1100px)').matches)show('inspector')
    requestAnimationFrame(()=>{
      const field=document.querySelector<HTMLElement>(`.sv-publish .sv-inspector textarea[aria-label="${label}"]`)
      if(!field)return
      revealSetting(field)
      field.focus()
    })
  }
  const editCaption=()=>{
    if(!captionStudio)customise(true)
    setCaptionStudio(!captionStudio)
  }
  const checks=[
    [t('Caption','Légende'),caption,'Post caption',i],
    [t('Image description','Description'),alt,'Alternative text',sheet],
  ] as const
  const post=()=> <SocialPost network={network} fr={fr} author={profile?.name||author} handle={profile?.handle} individual={profile?.kind==='profile'} avatar={profile?undefined:page.brand?.logo}
    title={title||p.name} text={caption} previewDevice={device} portraitVideo={mode==='movie'&&h>w}
    media={mode==='movie'?<PublishMovie p={film.current} plan={x.currentPlan}/>:<>
      <PostArtwork key={p.pages[sheet].id} x={x} index={sheet} artwork={film.current}/>
      {mode==='album'&&<div className="svp-paging">
        <button type="button" aria-label={t('Previous slide','Diapositive précédente')} disabled={!sheet} onClick={()=>turn(p.pages[sheet-1].id)}><ChevronLeft/></button>
        <span aria-live="polite">{sheet+1} / {p.pages.length}</span>
        <button type="button" aria-label={t('Next slide','Diapositive suivante')} disabled={sheet>=p.pages.length-1} onClick={()=>turn(p.pages[sheet+1].id)}><ChevronRight/></button>
      </div>}
    </>}/>
  const wideTools=useWorkspaceToolsRail()
  const delivery=wideTools&&<div className="sv-aids" data-context-rail="true" role="group" aria-label={t('Delivery','Diffusion')}>
    {rights.enabled('control.size')&&<Tool access="control.size" title={t('Platform & size','Plateforme et taille')} icon={Settings2} run={()=>x.openTool('Resize')}>{t('Size','Taille')}</Tool>}
    <Tool access="action.editor.caption" title={captionStudio?t('Back to post','Retour au post'):t('Caption','Légende')} icon={MessageSquareText} active={captionStudio} run={editCaption}>{captionStudio?t('Post','Post'):t('Caption','Légende')}</Tool>
    {x.queueAvailable&&!manual&&<Tool access="menu.planner" title={t('Schedule post','Planifier')} icon={CalendarClock} run={openPlanner}>{t('Schedule','Planifier')}</Tool>}
  </div>
  return <div className="pe-root sv-workspace sv-flow sv-publish">
    <EditorHead x={x} preview={()=>review(true)} workspaceTools={delivery}/>
    {exportPages&&<CarouselExport notify={x.notify} p={p} current={sheet} close={()=>setExportPages(false)}/>}
    <Ribbon fr={fr} name={t('Publishing tools','Outils de publication')}>
      <Group label={t('Export','Exporter')}>
        <Command label={t('Image','Image')} icon={Image} access="export.png" onClick={()=>x.exportAs?.('png')}/>
        {p.contentType==='carousel'
          ? <Command label={t('Export pages','Exporter les pages')} icon={Images} onClick={()=>setExportPages(true)}/>
          : <Command label={t('Carousel','Carrousel')} icon={Images} access="export.zip" onClick={()=>x.exportAs?.('zip')}/>}
        <Command label="PDF" icon={FileText} access="export.pdf" onClick={()=>x.exportAs?.('pdf')}/>
        {video&&<Command label="MP4" icon={Film} access="export.mp4" onClick={()=>x.exportAs?.('mp4')}/>}
        <Command label={t('Send a copy','Envoyer une copie')} icon={FileText} onClick={()=>x.exportAs?.('share')}/>
        <Command label={t('Backup','Sauvegarde')} icon={Package} onClick={()=>x.exportAs?.('verso')}/>
      </Group>
      {!wideTools&&<Group label={t('Delivery','Diffusion')}>
        {rights.enabled('control.size')&&<Command access="control.size" label={t('Platform & size','Plateforme et taille')} icon={Settings2} onClick={()=>x.openTool('Resize')}/>}
        <Command access="action.editor.caption" label={captionStudio?t('Back to post','Retour au post'):t('Caption','Légende')} icon={MessageSquareText} onClick={editCaption}/>
        {x.queueAvailable&&!manual&&<Command access="menu.planner" label={t('Schedule post','Planifier')} icon={CalendarClock} onClick={openPlanner}/>}
      </Group>}
    </Ribbon>
    {captionStudio?<div className="wr-caption-studio">
      <nav aria-label={t('Captions','Légendes')}>
        <h3>{t('Captions','Légendes')}</h3>
        {channels.map(c=><button type="button" key={c.id} data-access={networkAccess(c.id)}
          aria-pressed={network===c.id} onClick={()=>selectNetwork(c.id)}>
          <ProviderMark id={c.id} decorative/>{c.name}{network===c.id&&<Check/>}
        </button>)}
      </nav>
      <section className="wr-caption-edit">
        <h2>{channel.name} · {t('Caption','Légende')}</h2>
        <PostCopy project={p} page={master} change={patch} edit={x.edit} notify={x.notify} version={version}
          slide={mode==='album'?{page:p.pages[sheet],number:sheet+1,change:doc=>patch(doc,undefined,sheet)}:undefined}
          styles={formats[copyId]} onStyles={next=>setFormats(last=>({...last,[copyId]:next}))}
          onVersion={val=>val?selectNetwork(val):customise(false)}
          studio={<>
            {mode==='page'&&<button type="button" className="pe-btn outline" onClick={()=>x.media(url=>a.add('image',url),'Layer')}>
              <Plus/>{t('Add media','Ajouter un média')}</button>}
            {!manual?<button type="button" data-access={networkAccess(network)} className="pe-btn black" onClick={openPlanner}>
              {t('Continue to Publish','Continuer vers la publication')}</button>:
              <button type="button" className="pe-btn black" onClick={x.exportDesign}>{t('Export options','Options d’export')}</button>}
          </>}/>
      </section>
      <section className="wr-caption-post">
        <h3>{t('Post preview','Aperçu de publication')}</h3>
        {!preview&&post()}
        <button type="button" className="pe-btn outline" onClick={()=>openLayer(x.canvas)}>{t('Edit in Design','Modifier dans Création')}</button>
      </section>
    </div>:<>
    <MobilePanels fr={fr} panel={panel} show={show}/>
    <div className="pe-work sv-flow-grid" data-panel={panel}>
      <FlowOutline x={{...x,i:sheet}} page={layerPage} a={a} sections={sections} move={move} select={jump}
        search={search} query={query} change={change} close={()=>show('')} done={()=>show('')}/>
      <div className="sv-papers">
        <article className="sv-delivery">
          <div className="svp-tools">
            <label><ProviderMark id={network} decorative/>
              <select data-access="action.editor.preview_network" aria-label={t('Preview network','Réseau à prévisualiser')} value={network} onChange={e=>selectNetwork(e.target.value)}>
                {channels.map(c=><option data-access={networkAccess(c.id)} key={c.id} value={c.id}>{c.name}{c.id==='whatsapp'?' Status':''}</option>)}
              </select>
            </label>
            {selector}
            <select data-access="action.editor.post_format" aria-label={t('Post format','Format de publication')} value={mode} onChange={e=>{modeChange(e.target.value);turn(undefined)}}>
              <option value="page">{t('Single image','Image seule')}</option>
              {p.pages.length>1&&<option value="album">{t('Carousel','Carrousel')}</option>}
              {video&&<option value="movie">{t('Video','Vidéo')}</option>}
            </select>
            <div className="svp-devices" role="group" aria-label={t('Preview device','Appareil d’aperçu')}>
              {([
                ['desktop',Monitor,t('Desktop preview','Aperçu ordinateur')],
                ['laptop',Laptop,t('Laptop preview','Aperçu portable')],
                ['tablet',Tablet,t('Tablet preview','Aperçu tablette')],
                ['mobile',Smartphone,t('Mobile preview','Aperçu téléphone')],
              ] as const).map(([key,Icon,label])=><button key={key} data-device={key}
                data-access={key==='mobile'?'action.editor.phone_preview':'action.editor.desktop_preview'}
                type="button" aria-pressed={device===key} title={label} aria-label={label} onClick={()=>setDevice(key)}><Icon aria-hidden/></button>)}
            </div>
            <div className="svp-fit-control">
              <button type="button" className="svp-fit" aria-pressed={fit} title={t('Fit post to window','Ajuster à la fenêtre')}
                aria-label={t('Fit post to window','Ajuster à la fenêtre')} onClick={()=>fitPost(!fit)}><Scan/></button>
            </div>
            <button className="pe-btn outline svp-edit" onClick={editCaption}><MessageSquareText/>{t('Edit post text','Modifier le texte')}</button>
          </div>
          <div className="svp-context">{channelFor(destination)?.id!==network&&destination!=='Other'?
            t(`Preview only · The design keeps its ${destination} size (${w} × ${h} px).`,`Aperçu uniquement · Le visuel conserve le format ${destination} (${w} × ${h} px).`):
            t('Local preview · Cropping and line breaks can vary in the app.','Aperçu local · Le recadrage et les lignes peuvent varier dans l’application.')}</div>
          <div className="svp-fitbox" ref={holder}>{!preview && post()}</div>
          <div className="sv-call">
            <button className="pe-btn outline" onClick={x.exportDesign}><Package/>{t('Export options','Options d’export')}</button>
            {manual?<button className="pe-btn black" data-access="publish.manual" onClick={()=>x.exportAs?.(mode==='album'?'zip':mode==='movie'?'mp4':'png')}>
              <Package/>{mode==='movie'?'MP4':mode==='album'?'ZIP':'PNG'} · {t('Manual post','Publication manuelle')}</button>:
              x.queueAvailable&&<button className="pe-btn black" data-access={networkAccess(network)} onClick={openPlanner}><CalendarClock/>{t('Publish or queue','Publier ou planifier')}</button>}
          </div>
          <small>{manual?t('Copy the caption and attach the exported media in the destination app.','Copiez la légende et joignez les fichiers dans l’application de destination.'):
            t('Planner uses the current page as a JPEG. Export the complete carousel or video for manual publishing.','Le planning utilise la page actuelle en JPEG. Exportez le carrousel complet ou la vidéo pour la publication manuelle.')}</small>
        </article>
      </div>
      <Grip side="inspector" fr={fr}/>
      <aside className="sv-inspector">
        <button type="button" className="sv-close" onClick={()=>show('')}><X/>{t('Close','Fermer')}</button>
        <h3><ProviderMark id={network} decorative/>{channel.name} · {t('Post details','Détails de publication')}</h3>
        <PostCopy project={p} page={master} change={patch} edit={x.edit} notify={x.notify} version={version}
          inspector={{source:<>
            {mode==='album'&&<p className="svp-source">{t(`Caption from page ${i+1} · Description for slide ${sheet+1}`,`Légende de la page ${i+1} · Description de la diapositive ${sheet+1}`)}</p>}
            {!version&&variant!==undefined&&<div className="svp-source">
              {t(`${channel.name} uses its own caption. Changes here apply to the shared page caption.`,`${channel.name} utilise sa propre légende. Vous modifiez la légende partagée.`)}
              <button type="button" onClick={()=>customise(true)}>{t('Edit','Modifier')} {channel.name}</button>
            </div>}
          </>}}
          slide={mode==='album'?{page:p.pages[sheet],number:sheet+1,change:doc=>patch(doc,undefined,sheet)}:undefined}
          styles={formats[copyId]} onStyles={next=>setFormats(last=>({...last,[copyId]:next}))}
          onVersion={val=>val?selectNetwork(val):customise(false)}/>
        {(a.item||a.activeFolder)&&<section className="svp-selection">
          <strong>{a.group?.layer.folderName||a.item?.l.name||a.item?.raw||t('Group','Groupe')}</strong>
          <div>
            {x.write&&<button data-access="stage.write" type="button" className="sv-edit-mode" onClick={()=>openLayer(x.write!)}>
              {t('Edit in Write','Modifier dans Écrire')}</button>}
            <button type="button" className="sv-edit-mode" onClick={()=>openLayer(x.canvas)}>
              {t('Edit in Design','Modifier dans Création')}</button>
          </div>
        </section>}
        <h3>{t('Review','Vérification')}</h3>
        <section className="svp-review">{checks.map(([name,text,field,at])=>
          <button type="button" key={name} onClick={()=>focusText(field)}>
            {text.trim()?<Check/>:<MessageSquareText/>}
            {name}{mode==='album'?' · Page '+(at+1):''}
            <small>{text.trim()?t('Ready','Prêt'):t('Add','Ajouter')}</small>
          </button>)}
        </section>
        <section className="svp-spec">
          <strong>{t('Post preview','Aperçu de publication')}</strong>
          <span>{destination==='Other'?'':destination+' · '}{w} × {h} px · {mode==='page'?'Page '+(i+1):p.pages.length===1?'1 page':p.pages.length+' pages'}</span>
          {manual ? t('Export and share this format manually.','Exportez et partagez ce format manuellement.') :
            t('Planner attaches the current page as a JPEG. Choose the account and audience there.','Le planning joint la page active en JPEG. Choisissez le compte et le public dans le planning.')}
        </section>
      </aside>
    </div>
    </>}
    {preview&&<Popup title={channel.name+' · '+t('Post preview','Aperçu de publication')} close={()=>review(false)}>{post()}</Popup>}
  </div>
}
