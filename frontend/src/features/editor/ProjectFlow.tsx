import { InspectorFold, revealSetting } from './InspectorFold'
import { usePreviewIdentity } from '../publishing/PreviewIdentity'
import type { Piece } from '../planner/socialSchedule'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlignLeft, AlignCenter, AlignRight, Bold, CaseUpper, CaseLower, Check, ClipboardType, CodeXml,
  CopyPlus, CalendarClock, Scan, ChevronLeft, ChevronRight, Smartphone, Monitor, FileText, FilePlus2, Film, Highlighter, Images, Italic,
  MoveVertical, LetterText, ListTree, Languages, MessageSquareText, Package, Settings2, Strikethrough, Trash2,
  Underline, X, LockKeyhole, Type, Image, Files, NotebookText } from 'lucide-react'
import type { Brand } from '../brand/brand'
import { pageForSize, sharedPatch } from '../projects/copyVariants'
import { Inline, type RangePair } from '../canvas/Inline'
import { content, inkAt, mark, revise, stack, update, letterCase, validTextRuns, type Layer, type Emphasis } from '../layers/layers'
import { blankPage, clonePage, formatInfo, id, type Project, type Page } from '../projects/model'
import { targetOf } from '../publishing/placement'
import { channelFor, channels } from '../publishing/copy'
import { ProviderMark } from '../../ui/ProviderMark'
import { SocialPost } from '../publishing/SocialPost'
import { PublishMovie } from '../publishing/PublishMovie'
import { prepareWatermark } from '../export/watermark'
import { prepareMarks } from '../brand/legacyMarks'
import { paint } from '../rendering/render'
import '../publishing/publication.css'
import { compose } from '../rendering/scene'
import { Num } from '../../ui/NumberField'
import { Preview } from '../rendering/Preview'
import { usePolicy } from '../../app/Policy'
import { EditorHead, Popup } from '../canvas/CanvasView'
import { PostCopy } from '../publishing/PostCopy'
import { BuildFromText } from '../creation/Guided'
import type { EditorProps } from '../../app/types'
import { Grip, PageOutline, reorder } from './SidePanels'
import { Command, Group, Ribbon } from './Workflow'
import { builtInFaces,fontNames,type Face } from '../typography/faces'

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

function Structure({x,children,move,jump,close}:{x:EditorProps;children?:React.ReactNode;move:(from:number,to:number)=>void;jump:(i:number)=>void;close:()=>void}) {
  const fr=x.p.locale==='fr'
  return <>
    <section className="sv-outline">
      <button type="button" className="sv-close" onClick={close}><X/>{fr?'Fermer':'Close'}</button>
      <PageOutline x={x} select={jump} move={move}/>
      {children}
    </section>
    <Grip side="outline" fr={fr}/>
  </>
}

type Target={page:string;layer:string}
type ViewMode='pages'|'continuous'|'source'
type ManuscriptProps={ x:EditorProps; plan:()=>void; openDoc:(doc:Project)=>void; brand?:Brand|null }
export function Manuscript({x,plan,openDoc,brand}:ManuscriptProps) {
  const {p,fr,i,page,t,patch,move}=usePage(x)
  const lang=p.locale
  const policy=usePolicy()
  const sheets=useRef<HTMLDivElement>(null)
  const [panel,show]=useState('')
  const [modal,dialog]=useState('')
  const [layout,view]=useState<ViewMode>('pages')
  const [range,selectRange]=useState<RangePair>([0,0])
  const [target,choose]=useState<Target|null>(null)
  const session=useRef(Symbol())
  const blocks=(g:Page)=>stack(g).filter(l=>l.kind==='text'&&!l.hidden)
  const text=blocks(page)
  const remembered=x.target?.current
  const selectionKey=JSON.stringify([x.workspaceKey,p.id,page.id])
  const preferred=target?.page===page.id?target.layer:remembered?.key===selectionKey?remembered.layer:''
  const layer=text.find(l=>l.id===preferred)??text.find(l=>!l.locked&&l.field==='title')??text.find(l=>!l.locked)??text[0]
  const value=layer?content(page,layer,lang):''
  const from=Math.min(range[0],value.length),to=Math.min(range[1],value.length)
  const style=layer?inkAt(layer,lang,from):{}
  // Measure the selected page once for both the point controls and the live proof.
  const drawing=useMemo(()=>compose(p.pages[i],p.format,lang),[p.pages[i],p.format,lang])
  const current=drawing.items.find(item=>item.l.id===layer?.id)
  const editable=!!layer&&!layer.locked
  const blocked=!editable||layout==='source'
  const label=(l:Layer)=>({
    title:t('Headline','Titre'),label:t('Eyebrow','Surtitre'),body:t('Supporting text','Corps du texte'),footer:t('Footer','Pied de page'),
  })[l.field!]||l.name||t('Paragraph','Paragraphe')
  function start(n:number,l:Layer) {
    if(target?.layer!==l.id||target.page!==p.pages[n].id||n!==i) {
      session.current=Symbol()
      selectRange([0,0])
    }
    if(i!==n) x.select(n)
    choose({page:p.pages[n].id,layer:l.id})
    if(x.target) x.target.current={key:JSON.stringify([x.workspaceKey,p.id,p.pages[n].id]),layer:l.id}
  }
  function jump(n:number,l?:Layer) {
    x.select(n)
    selectRange([0,0])
    show('')
    if(l) start(n,l)
    requestAnimationFrame(()=>{
      const pg=sheets.current?.querySelector<HTMLElement>('[data-sheet="'+n+'"]')
      const field=l&&Array.from(pg?.querySelectorAll<HTMLElement>('[data-block]')??[]).find(el=>el.dataset.block===l.id)
      ;(field??pg)?.scrollIntoView({block:field?'center':'start',inline:'nearest'})
      field?.querySelector<HTMLElement>('[role=textbox],textarea')?.focus({preventScroll:true})
    })
  }
  function saveText(n:number,l:Layer,raw:string) {
    if(l.locked)return
    const pg=pageForSize(p.pages[n],p.format)
    const next=revise(pg,l,lang,raw)
    const runs=next.layers?.find(candidate=>candidate.id===l.id)?.runs?.[lang]
    if(runs&&!validTextRuns(runs,raw))return x.notify(t('Simplify the formatting of this paragraph.','Simplifiez la mise en forme de ce paragraphe.'))
    patch(sharedPatch(p.pages[n],p.format,next),session.current,n)
  }
  function change(props:Partial<Layer>) {
    if(!editable)return
    patch(sharedPatch(p.pages[i],p.format,update(page,layer,props)))
  }
  function emphasize(props:Emphasis) {
    if(blocked)return
    const next=mark(layer,lang,value.length,from,to,props)
    if(!validTextRuns(next.runs?.[lang]??[],value))return x.notify(t('Too many text styles','Trop de styles de texte'))
    if(from===to&&props.typeface) change({face:props.typeface,runs:next.runs})
    else change(next)
  }
  function toggle(key:'bold'|'italic'|'underline'|'strike') {
    emphasize({[key]:!(style[key]??(key==='bold'&&layer?.field==='title'))})
  }
  function casing(mode:'upper'|'lower') {
    if(!editable)return
    const result=letterCase(page,layer,lang,from,to,mode)
    if(result){patch(sharedPatch(p.pages[i],p.format,result.patch));selectRange([from,result.end])}
  }
  function addPage(copy=false) {
    if(p.pages.length>=policy.pages)return x.notify(t('Page limit reached','Limite de pages atteinte'))
    const pages=p.pages.slice()
    pages.splice(i+1,0,copy?clonePage(p.pages[i]):blankPage(page.brand))
    x.edit({pages})
    jump(i+1)
  }
  function paragraph() {
    if(stack(page).length>=64)return x.notify(t('Layer limit reached','Limite de calques atteinte'))
    const next:Layer={id:id(),name:t('Paragraph','Paragraphe'),kind:'text',en:'',fr:'',x:.09,w:.82,
      y:Math.min(.84,.49+.09*text.filter(l=>!l.field).length),size:38}
    patch(sharedPatch(p.pages[i],p.format,{layers:[...stack(page),next]}))
    jump(i,next)
  }
  function removePage() {
    if(p.pages.length===1)return
    x.edit({pages:p.pages.filter((_,n)=>n!==i)})
    jump(Math.min(i,p.pages.length-2))
    dialog('')
  }
  const words=(g:Page)=>blocks(g).map(l=>content(g,l,lang)).join(' ').trim().split(/\s+/).filter(Boolean).length
  const close=()=>dialog('')
  const [w,h]=formatInfo(p.format)
  const fp=(e:React.MouseEvent)=>e.preventDefault()
  const body=(
    <div ref={sheets} className="sv-papers">
      {p.pages.map((g,n)=>{
        if(layout!=='continuous'&&n!==i)return null
        const doc=pageForSize(g,p.format)
        return <article key={g.id+lang} className="sv-paper" data-sheet={n} aria-current={n===i?'page':undefined}
          onClick={()=>{if(n!==i)x.select(n)}}>
          <div className="sv-paper-top"><span>{p.name}</span><span>{String(n+1).padStart(2,'0')} / {String(p.pages.length).padStart(2,'0')}</span></div>
          {blocks(doc).map(l=>{
            const raw=content(doc,l,lang)
            const name=label(l),heading=l.field==='title'
            return <div key={l.id} data-block={l.id} data-field={l.field} className="sv-field"
              data-current={n===i&&layer?.id===l.id}>
              <div className="sv-field-name">{l.locked&&<LockKeyhole/>}{name}</div>
              {layout==='source'?<textarea spellCheck={false} aria-label={name} rows={Math.min(20,Math.max(2,raw.split('\n').length))}
                value={raw} readOnly={l.locked} maxLength={4000} onFocus={()=>start(n,l)} onChange={e=>saveText(n,l,e.target.value)}/>
                :<Inline item={{raw,l,ink:'inherit',bold:heading,face:l.face??'Inter',size:16,leading:1.5,tracking:0,align:l.align??'left'}}
                   manuscript={{label:name,locked:l.locked,activate:()=>start(n,l),placeholder:heading?t('Give this page a title','Donnez un titre à votre page'):
                     l.field==='label'?t('Section or series name','Rubrique ou collection'):
                     l.field==='footer'?t('Add a credit or call to action','Crédit ou appel à l’action'):t('Start writing…','Commencez à écrire…')}}
                   lang={lang} range={range} setRange={selectRange} write={str=>saveText(n,l,str)}
                   finish={()=>x.canvas()} cancel={()=>x.cancelEdit?.(session.current)} format={toggle}/>}
            </div>
          })}
          {!blocks(doc).length&&<button type="button" onClick={()=>{if(i===n)paragraph();else jump(n)}}>{n===i?t('Add a paragraph','Ajouter un paragraphe'):t('Select this page','Sélectionner cette page')}</button>}
          <footer>{words(doc)} {t('words','mots')} · {lang.toUpperCase()}</footer>
        </article>
      })}
    </div>
  )
  return <div className="pe-root sv-workspace sv-flow sv-write">
    <EditorHead x={x} preview={()=>dialog('preview')}/>
    <Ribbon name={t('Writing tools','Outils de rédaction')} fr={fr}>
      <Group label={t('Draft','Brouillon')}>
        <Command label={t('Build from text','Créer à partir de texte')} icon={ClipboardType} onClick={()=>dialog('build')}/>
        <Command label={t('New page','Nouvelle page')} icon={FilePlus2} onClick={()=>addPage()}/>
        <Command label={t('Paragraph','Paragraphe')} icon={LetterText} onClick={paragraph}/>
      </Group>
      <Group label={t('Text','Texte')}>
        {([['bold',Bold,t('Bold','Gras')],['italic',Italic,t('Italic','Italique')],['underline',Underline,t('Underline','Souligner')],['strike',Strikethrough,t('Strike','Barrer')]] as const).map(([key,icon,name])=>
          <Command key={key} label={name} disabled={blocked} icon={icon} active={style[key]??(key==='bold'&&layer?.field==='title')} onMouseDown={fp} onClick={()=>toggle(key)}/>)}
        <Command label={t('Highlight','Surligner')} icon={Highlighter} disabled={blocked} active={!!style.highlight} onMouseDown={fp}
          onClick={()=>emphasize({highlight:style.highlight?undefined:'#f7dd8e'})}/>
        <Command label={t('Uppercase','Majuscules')} icon={CaseUpper} disabled={blocked} onMouseDown={fp} onClick={()=>casing('upper')}/>
        <Command label={t('Lowercase','Minuscules')} icon={CaseLower} disabled={blocked} onMouseDown={fp} onClick={()=>casing('lower')}/>
      </Group>
      <Group label={t('Document view','Affichage')}>
        {([['pages',NotebookText,t('Page','Page')],['continuous',Files,t('Continuous','En continu')],['source',CodeXml,t('Source','Source')]] as const).map(([mode,icon,name])=>
          <Command key={mode} label={name} icon={icon} active={layout===mode} onClick={()=>{view(mode);jump(i)}}/>)}
      </Group>
      <Group label={t('Pages','Pages')}>
        <Command label={t('Duplicate','Dupliquer')} icon={CopyPlus} onClick={()=>addPage(true)}/>
        <Command label={t('Delete','Supprimer')} icon={Trash2} disabled={p.pages.length<2} onClick={()=>dialog('delete')}/>
      </Group>
    </Ribbon>
    <MobilePanels fr={fr} panel={panel} show={show}/>
    <div className="pe-work sv-flow-grid" data-panel={panel}>
      <Structure x={x} move={move} jump={jump} close={()=>show('')}>
        <h3>{t('Structure','Structure')}</h3>
        <div className="sv-blocks">{text.map(l=>
          <button type="button" key={l.id} onClick={()=>jump(i,l)} aria-pressed={l.id===layer?.id}>
            {l.locked?<LockKeyhole/>:<Type/>}<span>{content(page,l,lang).trim()||label(l)}</span>
          </button>)}</div>
      </Structure>
      {body}
      <Grip side="inspector" fr={fr}/>
      <aside className="sv-inspector">
        <button type="button" className="sv-close" onClick={()=>show('')}><X/>{t('Close','Fermer')}</button>
        <h3 className="sv-property-caption"><Settings2/>{t('Inspector','Propriétés')}<span>{t('Page','Page')} {i+1} / {p.pages.length}</span></h3>
        <InspectorFold className="sv-writing-meta" title={t('Language & counts','Langue et statistiques')} icon={Languages} summary={lang.toUpperCase()}>
          <label>{t('Language','Langue')}<select value={lang} onChange={e=>{x.edit({locale:e.target.value as 'en'|'fr'});selectRange([0,0])}}>
            <option value="en">English</option><option value="fr">Français</option>
          </select></label>
          <dl><div><dt>{t('Words','Mots')}</dt><dd>{words(page)}</dd></div>
            <div><dt>{t('Characters','Caractères')}</dt><dd>{text.reduce((n,l)=>n+Array.from(content(page,l,lang)).length,0)}</dd></div>
          </dl>
        </InspectorFold>
        <InspectorFold title={t('Text formatting','Mise en forme')} icon={Type} summary={layer && label(layer)}>
          {!layer ? <button type="button" onClick={paragraph}><LetterText/>{t('Add a paragraph','Ajouter un paragraphe')}</button> : <>
            <small>{layer.locked?t('Locked','Verrouillé'):layout==='source'?t('Source','Source'):from!==to?t('Selection','Sélection'):t('Text layer','Calque de texte')}</small>
            <label>{t('Typeface','Police')}<select disabled={blocked} value={style.typeface??layer.face??'Inter'} onChange={e=>emphasize({typeface:e.target.value as Face})}>
              {builtInFaces.map(id=><option key={id} value={id}>{fontNames[id]}</option>)}
            </select></label>
            {current && !blocked && <div className="sv-metrics">
              <div><small>{t('Font size','Corps')}</small>
                <Num text={t('Layer size','Corps du calque')} min={8} max={400} caption="Aa" unit="px" value={current.nominal} change={size=>change({size})}/></div>
              <div><small>{t('Line height','Interligne')}</small>
                <Num text={t('Layer line height','Interligne du calque')} min={80} max={250} caption={<MoveVertical/>} unit="%" value={current.leading*100} change={n=>change({leading:n/100})}/></div>
            </div>}
            <div className="sv-align">
              {([['left',AlignLeft,t('Align left','Aligner à gauche')],['center',AlignCenter,t('Centre','Centrer')],['right',AlignRight,t('Align right','Aligner à droite')]] as const).map(([align,Icon,name])=>
                <button key={align} disabled={blocked} aria-label={name} title={name} aria-pressed={(current?.align??'left')===align} onClick={()=>change({align})}><Icon/></button>)}
              <label>{t('Ink','Encre')}<input type="color" disabled={blocked} value={style.ink??current?.ink??'#263d38'} onChange={e=>emphasize({ink:e.target.value})}/></label>
            </div>
            {blocked ? <button className="sv-edit-mode" type="button" onClick={()=>layer.locked?x.canvas():view('pages')}>
              {layer.locked?t('Open Design to unlock','Ouvrir Création pour déverrouiller'):t('Return to page formatting','Revenir à la mise en forme')}
            </button> : from!==to && <small>{t('Typeface and ink apply to the selection. Size, spacing and alignment affect the layer.','Police et couleur pour la sélection. Corps, interligne et alignement pour le calque.')}</small>}
          </>}
        </InspectorFold>
        <InspectorFold title={t('Design preview','Aperçu du visuel')} icon={Scan} summary={w+' × '+h+' px'}>
          <button className="sv-proof-link" onClick={x.canvas} title={t('Open Design','Ouvrir Création')}><Artwork x={x}/></button>
          <button type="button" className="sv-edit-mode" onClick={x.canvas}>{t('Edit in Design','Modifier dans Création')}<ChevronRight/></button>
        </InspectorFold>
      </aside>
    </div>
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
    <button type="button" aria-pressed={panel==='outline'} onClick={()=>show(panel==='outline'?'':'outline')}><ListTree/>{fr?'Plan':'Outline'}</button>
    <button type="button" aria-pressed={panel==='inspector'} onClick={()=>show(panel==='inspector'?'':'inspector')}><Settings2/>{fr?'Propriétés':'Inspector'}</button>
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
    a.captions!==b.captions||a.captionsFr!==b.captionsFr||a.pages.length!==b.pages.length)return false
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

export function Publication({x}:{x:EditorProps}) {
  const {p,i,page,fr,t,move,patch,master}=usePage(x)
  const [panel,show]=useState('')
  const [preview,review]=useState(false)
  const [w,h]=formatInfo(p.format)
  const destination=targetOf(p)
  const [chosen,choose]=useState<{target:string;id:string}>()
  const network=chosen?.target===destination?chosen.id:channelFor(destination)?.id??'linkedin'
  const [specific,customise]=useState<boolean>()
  const film=useRef(p)
  if(!sameMovie(film.current,p))film.current=p
  const [fit,fitPost]=useState(true)
  const holder=useRef<HTMLDivElement>(null)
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
  },[preview,fit,network])
  const [compact,device]=useState(false)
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
  const editCaption=()=>focusText('Post caption')
  const checks=[
    [t('Caption','Légende'),caption,'Post caption',i],
    [t('Image description','Description'),alt,'Alternative text',sheet],
  ] as const
  const post=()=> <SocialPost network={network} fr={fr} author={profile?.name||author} handle={profile?.handle} individual={profile?.kind==='profile'} avatar={profile?undefined:page.brand?.logo}
    title={title||p.name} text={caption} compact={compact} portraitVideo={mode==='movie'&&h>w}
    media={mode==='movie'?<PublishMovie p={film.current} plan={x.currentPlan}/>:<>
      <PostArtwork key={p.pages[sheet].id} x={x} index={sheet} artwork={film.current}/>
      {mode==='album'&&<div className="svp-paging">
        <button type="button" aria-label={t('Previous slide','Diapositive précédente')} disabled={!sheet} onClick={()=>turn(p.pages[sheet-1].id)}><ChevronLeft/></button>
        <span aria-live="polite">{sheet+1} / {p.pages.length}</span>
        <button type="button" aria-label={t('Next slide','Diapositive suivante')} disabled={sheet>=p.pages.length-1} onClick={()=>turn(p.pages[sheet+1].id)}><ChevronRight/></button>
      </div>}
    </>}/>
  return <div className="pe-root sv-workspace sv-flow sv-publish">
    <EditorHead x={x} preview={()=>review(true)}/>
    <Ribbon fr={fr} name={t('Publishing tools','Outils de publication')}>
      <Group label={t('Export','Exporter')}>
        <Command label={t('Image','Image')} icon={Image} onClick={()=>x.exportAs?.('png')}/>
        <Command label={t('Carousel','Carrousel')} icon={Images} onClick={()=>x.exportAs?.('zip')}/>
        <Command label="PDF" icon={FileText} onClick={()=>x.exportAs?.('pdf')}/>
        {video&&<Command label="MP4" icon={Film} onClick={()=>x.exportAs?.('mp4')}/>}
        <Command label={t('Backup','Sauvegarde')} icon={Package} onClick={()=>x.exportAs?.('ewstudio')}/>
      </Group>
      <Group label={t('Delivery','Diffusion')}>
        {rights.enabled('control.size')&&<Command label={t('Platform & size','Plateforme et taille')} icon={Settings2} onClick={()=>x.openTool('Resize')}/>}
        <Command label={t('Caption','Légende')} icon={MessageSquareText} onClick={editCaption}/>
        {x.queueAvailable&&!manual&&<Command label={t('Schedule post','Planifier')} icon={CalendarClock} onClick={openPlanner}/>}
      </Group>
    </Ribbon>
    <MobilePanels fr={fr} panel={panel} show={show}/>
    <div className="pe-work sv-flow-grid" data-panel={panel}>
      <Structure x={x} move={move} jump={jump} close={()=>show('')}>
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
      </Structure>
      <div className="sv-papers">
        <article className="sv-delivery">
          <div className="svp-tools">
            <label><ProviderMark id={network} decorative/>
              <select aria-label={t('Preview network','Réseau à prévisualiser')} value={network} onChange={e=>selectNetwork(e.target.value)}>
                {channels.map(c=><option key={c.id} value={c.id}>{c.name}{c.id==='whatsapp'?' Status':''}</option>)}
              </select>
            </label>
            {selector}
            <select aria-label={t('Post format','Format de publication')} value={mode} onChange={e=>{modeChange(e.target.value);turn(undefined)}}>
              <option value="page">{t('Single image','Image seule')}</option>
              {p.pages.length>1&&<option value="album">{t('Carousel','Carrousel')}</option>}
              {video&&<option value="movie">{t('Video','Vidéo')}</option>}
            </select>
            <div>
              <button type="button" aria-pressed={!compact} title={t('Desktop preview','Aperçu ordinateur')} aria-label={t('Desktop preview','Aperçu ordinateur')} onClick={()=>device(false)}><Monitor/></button>
              <button type="button" aria-pressed={compact} title={t('Phone preview','Aperçu téléphone')} aria-label={t('Phone preview','Aperçu téléphone')} onClick={()=>device(true)}><Smartphone/></button>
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
            {manual?<button className="pe-btn black" onClick={()=>x.exportAs?.(mode==='album'?'zip':mode==='movie'?'mp4':'png')}>
              <Package/>{mode==='movie'?'MP4':mode==='album'?'ZIP':'PNG'} · {t('Manual post','Publication manuelle')}</button>:
              x.queueAvailable&&<button className="pe-btn black" onClick={openPlanner}><CalendarClock/>{t('Publish or queue','Publier ou planifier')}</button>}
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
      </aside>
    </div>
    {preview&&<Popup title={channel.name+' · '+t('Post preview','Aperçu de publication')} close={()=>review(false)}>{post()}</Popup>}
  </div>
}
