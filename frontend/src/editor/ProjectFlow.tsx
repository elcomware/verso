import { useLayoutEffect, useRef, useState } from 'react'
import { AlignLeft, AlignCenter, AlignRight, Bold, CaseUpper, CaseLower, Check, ClipboardType, CodeXml,
  CopyPlus, CalendarClock, FileText, FilePlus2, Film, Highlighter, Images, Italic,
  LetterText, ListTree, MessageSquareText, Package, Settings2, Strikethrough, Trash2,
  Underline, X, LockKeyhole, Type, Image, Files, NotebookText } from 'lucide-react'
import type { Brand } from '../brand'
import { pageForSize, sharedPatch } from '../copyVariants'
import { features } from '../features/release'
import { Inline, type RangePair } from '../Inline'
import { content, inkAt, mark, revise, stack, update, letterCase, validTextRuns, type Layer, type Emphasis } from '../layers'
import { blankPage, clonePage, formatInfo, id, type Project, type Page } from '../model'
import { targetOf } from '../placement'
import { Preview } from '../Preview'
import { usePolicy } from '../Policy'
import { EditorHead, Popup } from '../pro/CanvasView'
import { PostCopy } from '../pro/PostCopy'
import { BuildFromText } from '../pro/Guided'
import type { EditorProps } from '../pro/types'
import { Grip, PageOutline, reorder } from './SidePanels'
import { Command, Group, Ribbon } from './Workflow'
import { builtInFaces,fontNames,type Face } from '../fonts/faces'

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
        <h3>{t('Inspector','Propriétés')}</h3>
        <section>
          <label>{t('Language','Langue')}<select value={lang} onChange={e=>{x.edit({locale:e.target.value as 'en'|'fr'});selectRange([0,0])}}>
            <option value="en">English</option><option value="fr">Français</option>
          </select></label>
          {layer&&<><strong>{label(layer)}</strong>
            <label>{t('Typeface','Police')}<select disabled={blocked} value={style.typeface??layer.face??'Inter'} onChange={e=>emphasize({typeface:e.target.value as Face})}>
              {builtInFaces.map(id=><option key={id} value={id}>{fontNames[id]}</option>)}
            </select></label>
            <div className="sv-align">
              {([['left',AlignLeft,t('Align left','Aligner à gauche')],['center',AlignCenter,t('Centre','Centrer')],['right',AlignRight,t('Align right','Aligner à droite')]] as const).map(([align,Icon,name])=>
                <button key={align} disabled={blocked} aria-label={name} title={name} aria-pressed={(layer.align??'left')===align} onClick={()=>change({align})}><Icon/></button>)}
              <label>{t('Ink','Encre')}<input type="color" disabled={blocked} value={style.ink??'#263d38'} onChange={e=>emphasize({ink:e.target.value})}/></label>
            </div>
            <small>{from!==to?(to-from)+' '+t('selected characters','caractères sélectionnés'):t('Applies to the whole text layer','Appliqué à tout le calque')}</small></>}
        </section>
        <section>
          <strong>{t('Design preview','Aperçu du visuel')}</strong>
          <button className="sv-proof-link" onClick={x.canvas} title={t('Open Design','Ouvrir Création')}><Artwork x={x}/></button>
          <small>{targetOf(p)} · {w} × {h} px</small>
        </section>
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

export function Publication({x}:{x:EditorProps}) {
  const {p,i,page,fr,t,move,patch,master}=usePage(x)
  const [panel,show]=useState('')
  const [preview,review]=useState(false)
  const [w,h]=formatInfo(p.format)
  const {caption,alt}=page[p.locale]
  const jump=(n:number)=>{x.select(n);show('')}
  return <div className="pe-root sv-workspace sv-flow sv-publish">
    <EditorHead x={x} preview={()=>review(true)}/>
    <Ribbon fr={fr} name={t('Publishing tools','Outils de publication')}>
      <Group label={t('Export','Exporter')}>
        <Command label={t('Image','Image')} icon={Image} onClick={()=>x.exportAs?.('png')}/>
        <Command label={t('Carousel','Carrousel')} icon={Images} onClick={()=>x.exportAs?.('zip')}/>
        <Command label="PDF" icon={FileText} onClick={()=>x.exportAs?.('pdf')}/>
        {features.video&&<Command label="MP4" icon={Film} onClick={()=>x.exportAs?.('mp4')}/>}
        <Command label={t('Backup','Sauvegarde')} icon={Package} onClick={()=>x.exportAs?.('ewstudio')}/>
      </Group>
      <Group label={t('Delivery','Diffusion')}>
        <Command label={t('Caption','Légende')} icon={MessageSquareText} onClick={()=>{show('inspector');requestAnimationFrame(()=>document.querySelector<HTMLElement>('.sv-publish textarea')?.focus())}}/>
        {x.queueAvailable&&<Command label={t('Schedule post','Planifier')} icon={CalendarClock} onClick={x.schedule}/>}
      </Group>
    </Ribbon>
    <MobilePanels fr={fr} panel={panel} show={show}/>
    <div className="pe-work sv-flow-grid" data-panel={panel}>
      <Structure x={x} move={move} jump={jump} close={()=>show('')}>
        <h3>{t('Review','Vérification')}</h3>
        <section className="sv-steps">{[[t('Caption','Légende'),caption],[t('Image description','Description'),alt]].map(([name,text])=>
          <div key={name}>{text.trim()?<Check/>:<MessageSquareText/>}{name}<small>{text.trim()?t('Ready','Prêt'):t('Empty','Vide')}</small></div>)}
        </section>
      </Structure>
      <div className="sv-papers">
        <article className="sv-delivery">
          <div className="sv-paper-top"><span>{p.name}</span><span>{i+1} / {p.pages.length}</span></div>
          <Artwork x={x}/>
          {caption&&<p>{caption}</p>}
          <small>{targetOf(p)} · {w} × {h} px</small>
          <div className="sv-call">
            <button className="pe-btn outline" onClick={x.exportDesign}><Package/>{t('Export options','Options d’export')}</button>
            {x.queueAvailable&&<button className="pe-btn black" onClick={x.schedule}><CalendarClock/>{t('Publish or queue','Publier ou planifier')}</button>}
          </div>
          {x.queueAvailable&&<small>{t('Planner uses the current page as a JPEG. Export the complete carousel or video for manual publishing.','Le planning utilise la page actuelle en JPEG. Exportez le carrousel complet ou la vidéo pour la publication manuelle.')}</small>}
        </article>
      </div>
      <Grip side="inspector" fr={fr}/>
      <aside className="sv-inspector">
        <button type="button" className="sv-close" onClick={()=>show('')}><X/>{t('Close','Fermer')}</button>
        <h3>{t('Post details','Détails de publication')}</h3>
        <section><PostCopy project={p} page={master} change={patch} edit={x.edit} notify={x.notify}/></section>
      </aside>
    </div>
    {preview&&<Popup title={t('Page preview','Aperçu de la page')} close={()=>review(false)}><Artwork x={x}/></Popup>}
  </div>
}
