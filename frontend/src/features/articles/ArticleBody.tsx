import { Group,Command } from '../../editor/Workflow'
import { BookBlockTools } from './BookTools'
import { bookStructure, type BookLayout, partNames } from './bookDesign.ts'
import { createPortal } from 'react-dom'
import { plain } from '../../editor/SidePanels'
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowUp, Bold, BookOpen, CaseSensitive, LetterText, Rows3,
  Bookmark, Files, ListTree, Search, Type, X, CodeXml, Copy, Eraser, GripVertical, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered,
  MessageSquareQuote, Minus, Plus, Redo2, Sigma, Strikethrough, Subscript, Superscript,
  Table2, Trash2, Underline, Undo2, Unlink, type LucideIcon,
} from 'lucide-react'
import { articleKinds, articleLimit, bookLimit, articleURL, makeBlock, mediaKinds, moveBlock, textKinds, type Block } from './articleText.ts'
import { applyRichStyle, changeRichCase, reviseRichText, type RichRun, type RichStyle, type LetterCase } from '../../richStyle.ts'
import { labels, EquationEdit, MediaEdit, Reader, TableEdit } from './ArticleElements'
import { cursor, RichField, selectText, type SelectionRange } from './RichField'
import { StudioHelp } from '../../pro/StudioHelp'
import './articleBody.css'

export type BodyCommands = { insertImage:()=>void }
type Props = {
  commands?:Ref<BodyCommands>
  ribbon?:HTMLDivElement|null;design?:boolean
  layout?:BookLayout; locale?:'fr'|'en'; book?:boolean; outline?:HTMLDivElement|null; inspector?:HTMLDivElement|null
  blocks:Block[]; onChange:(blocks:Block[])=>void; fr:boolean; readOnly?:boolean; children?:ReactNode }
type Change = RichStyle & { href?:string }
const clear:Change={bold:undefined,italic:undefined,underline:undefined,strike:undefined,script:undefined,scale:undefined,highlight:undefined,ink:undefined,href:undefined}
const bound = (runs:RichRun[],from:number,to:number) => runs.filter(r=>r.to>from&&r.from<to).map(r=>({
  ...r,from:Math.max(from,r.from)-from,to:Math.min(to,r.to)-from,
}))

export function ArticleBody({commands,ribbon,design,blocks,onChange,fr,readOnly,children,book,layout,outline,inspector,locale=fr?'fr':'en'}:Props) {
  const [source,raw]=useState(false)
  const [search,find]=useState('')
  const t=(en:string,f:string)=>fr?f:en
  const [kind,choose]=useState<Block['kind']>('paragraph')
  const [id,setId]=useState(blocks[0]?.id)
  const [range,select]=useState<SelectionRange>({from:0,to:0})
  const [notice,say]=useState('')
  // Only the drop indicator changes while crossing blocks. Keep it out of
  // React state so long books aren't redrawn on each dragover event.
  const targetRow=useRef<HTMLElement|null>(null)
  function highlight(node:HTMLElement|null) {
    if (targetRow.current===node) return
    if (targetRow.current) delete targetRow.current.dataset.drop
    if (node) node.dataset.drop='true'
    targetRow.current=node
  }
  const [removal,ask]=useState('')
  const [link,prompt]=useState<{label:string;url:string;from:number;to:number}>()
  const drag=useRef('')
  const root=useRef<HTMLDivElement>(null)
  const undo=useRef<Block[][]>([]),redo=useRef<Block[][]>([])
  const last=useRef({id:'',time:0})
  const active=Math.max(0,blocks.findIndex(b=>b.id===id))
  const item=blocks[active]
  const text=item && !source && textKinds.includes(item.kind)
  const limit=book?bookLimit:articleLimit
  const max=blocks.length>=limit
  const existing=item?.runs?.find(r=>r.from<=range.from && r.to>range.from)
  const structure=useMemo(()=>book?bookStructure(blocks,locale==='fr',layout):[],[book,blocks,locale,layout])
  const query=plain(search.trim())
  const blockName=(k:Block['kind'])=>labels[k][fr?1:0]
  const field=()=>root.current?.querySelector<HTMLElement>('.ab-block[data-active=true] .ab-field')
  const act=(block:Block)=>{
    if (block.id!==id) {setId(block.id);select({from:0,to:0});prompt(undefined);ask('')}
  }
  function change(next:Block[],typing='') {
    const now=Date.now()
    if (!typing || typing!==last.current.id || now-last.current.time>650) {
      undo.current.push(blocks)
      if (undo.current.length>50) undo.current.shift()
      // The store allows up to 4 MiB per document. Bound historical images
      // separately so replacing photos cannot retain 50 full-size copies.
      if(!typing && blocks.some(b=>b.src)) {
        const photos=new Set(next.map(b=>b.src))
        let bytes=0
        for(let i=undo.current.length-1;i>=0;i--) {
          for(const b of undo.current[i]) if(b.src&&!photos.has(b.src)) {
            photos.add(b.src)
            bytes+=b.src.length
          }
          if(bytes>12*1024*1024){undo.current.splice(0,i+1);break}
        }
      }
    }
    last.current={id:typing,time:now}
    redo.current=[]
    onChange(next)
    say('');ask('')
  }
  function typeset(font:NonNullable<Block['font']>,leading:number) {
    change(blocks.map(b=>textKinds.includes(b.kind)?{
      ...b,
      font,
      leading:b.kind==='h2'||b.kind==='h3'?115:leading,
    }:b))
  }
  function travel(back:boolean) {
    const source=back?undo:redo
    const next=source.current.pop()
    if (!next) return
    ;(back?redo:undo).current.push(blocks)
    last.current={id:'',time:0}
    prompt(undefined);ask('');say('')
    onChange(next)
  }
  function patch(block:Block,values:Partial<Block>,typing=false) {
    const updated={...block,...values}
    if (updated.runs && updated.runs.length>1000) {say(t('Split this block before adding more styles.','Scindez ce bloc avant de poursuivre.'));return}
    change(blocks.map(b=>b.id===block.id?updated:values.featured && b.featured?{...b,featured:false}:b),typing?block.id:'')
  }
  function focus(index:number,r?:SelectionRange) {
    requestAnimationFrame(()=>{
      const row=root.current?.querySelectorAll<HTMLElement>('.ab-block')[index]
      const box=row?.querySelector<HTMLElement>('.ab-field')
      const control=box || row?.querySelector<HTMLElement>('textarea, input:not([type=file]), button:not(.ab-grip)')
      control?.focus({preventScroll:true})
      if (r&&box) {selectText(box,r);select(r)}
      if (row && !r) row.scrollIntoView({block:'nearest'})
    })
  }
  function add(index:number,k:Block['kind'],copy?:Block) {
    if (max) return
    const block=makeBlock(k)
    const next=[...blocks]
    next.splice(index,0,copy?{...copy,id:block.id,featured:undefined}:block)
    act(block);change(next);focus(index)
  }
  function chapter() {
    if(blocks.length>limit-3)return
    const heading=makeBlock('h2')
    if (structure.at(-1)?.part==='front')heading.print={part:'body'}
    const next=[...blocks,makeBlock('pagebreak'),heading,makeBlock('paragraph')]
    change(next)
    act(heading)
    find('')
    focus(next.length-2)
  }
  function move(from:number,to:number) {
    if(!blocks[from]||!blocks[to]) return
    change(moveBlock(blocks,from,to));act(blocks[from]);focus(to)
  }
  function split(b:Block,r:SelectionRange,index:number) {
    if (max) {say(t('Up to '+limit+' blocks.',limit+' blocs maximum.'));return}
    const left={...b,text:b.text.slice(0,r.from),runs:bound(b.runs||[],0,r.from)}
    const right={...makeBlock('paragraph'),text:b.text.slice(r.to),rich:b.rich,runs:bound(b.runs||[],r.to,b.text.length)}
    const next=[...blocks]
    next.splice(index,1,left,right)
    act(right);change(next);focus(index+1,{from:0,to:0})
  }
  const target=()=>{
    const el=field()
    // A swatch or selector can take focus while the old DOM range remains
    // collapsed in a freshly painted field. Keep the author's selection
    // across rapid toolbar changes, even before the next animation frame.
    const r=(el && el===document.activeElement && cursor(el)) || range
    const from=Math.min(r.from,item.text.length),to=Math.min(r.to,item.text.length)
    return from<to?{from,to}:{from:0,to:item.text.length}
  }
  function mark(delta:Change) {
    if (!text) return
    const r=target()
    if (!r.to) {say(t('Write a few words first.','Écrivez quelques mots.'));return}
    select(r)
    patch(item,{rich:true,runs:applyRichStyle(item.runs||[],r.from,r.to,delta)})
    focus(active,r)
  }
  function toggle(name:'bold'|'italic'|'underline'|'strike'|'link') {
    if (name==='link') {
      const r=target()
      prompt({...r,label:item.text.slice(r.from,r.to),url:existing?.href||''})
    } else mark({[name]:existing?.[name]?undefined:true})
  }
  function saveLink() {
    if (!link || !articleURL(link.url) || !link.label.trim()) return
    const value=item.text.slice(0,link.from)+link.label+item.text.slice(link.to)
    if (Array.from(value).length>16000) return
    const to=link.from+link.label.length
    patch(item,{text:value,rich:true,runs:applyRichStyle(reviseRichText(item.runs||[],item.text,value),link.from,to,{href:link.url.trim()})})
    prompt(undefined);focus(active,{from:link.from,to})
  }
  useEffect(()=>{
    const capture=()=>{
      const el=field()
      if (!el || el!==document.activeElement) return
      const r=cursor(el)
      if(r) select(prev=>prev.from===r.from&&prev.to===r.to?prev:r)
    }
    document.addEventListener('selectionchange',capture)
    return ()=>document.removeEventListener('selectionchange',capture)
  },[active])
  useImperativeHandle(commands,()=>({
    insertImage:()=>{if(!readOnly)add(active+1,'image')},
  }))
  if(readOnly) return <>{children}<Reader blocks={blocks} fr={fr} locale={locale}/></>
  const button=(label:string,Icon:LucideIcon,click:()=>void,disabled=false,pressed?:boolean)=>
    <button key={label} type="button" title={label} aria-label={label} disabled={disabled} aria-pressed={pressed}
      onMouseDown={e=>e.preventDefault()} onClick={click}><Icon size={16}/></button>
  const options=(values:Block['kind'][])=>values.map(k=><option key={k} value={k}>{blockName(k)}</option>)
  const addIcon=(k:Block['kind'],icon:LucideIcon)=>button(t('Insert ','Insérer ')+blockName(k),icon,()=>add(active+1,k),max)
  const defaultSize=item?.kind==='h2'?30:item?.kind==='h3'?23:17
  const sheets:{block:Block;index:number}[][]=[[]]
  blocks.forEach((block,index)=>{
    sheets[sheets.length-1].push({block,index})
    if(block.kind==='pagebreak')sheets.push([])
  })
  const style=(k:string,Icon:LucideIcon,label:string)=>button(label,Icon,()=>toggle(k as 'bold'),!text,!!existing?.[k as 'bold'])
  const matches = query ? blocks.map((b,i)=>plain([
    b.text,b.alt,blockName(b.kind),b.print?.bookmark,structure[i]?.label,
  ].join(' ')).includes(query)) : null
  return <div className="ab-editor" data-design={design} data-print={book?layout?.style:undefined} lang={locale} ref={root} onKeyDown={e=>{
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase()) && (e.target as HTMLElement).closest('.ab-block,.ab-ribbon')) {
      e.preventDefault();travel(e.key.toLowerCase()==='z'&&!e.shiftKey)
    }
  }}>
    {outline && createPortal(<>
      {sheets.length>1&&<div className="wr-pages">
        <strong><Files size={15}/>Pages <small>{sheets.length}</small></strong>
        <div>{sheets.map((sheet,i)=>
          <button key={i} type="button" aria-label={'Page '+(i+1)} aria-pressed={sheet.some(b=>b.index===active)}
            onClick={()=>{
              if(sheet[0]){act(sheet[0].block);focus(sheet[0].index)}
              else if(!max)add(blocks.length,'paragraph')
            }}>{i+1}</button>)}</div>
      </div>}
      <div className="wr-structure-head">
        <strong><ListTree size={15}/>{book?t('Chapters','Chapitres'):t('Outline','Plan')}</strong>
        {book && <button type="button" disabled={blocks.length>limit-3} onClick={chapter}>
          <Plus size={15}/>{t('Add chapter','Ajouter un chapitre')}
        </button>}
      </div>
      <div className="wr-search"><Search size={14}/><input type="search" aria-label={t('Search blocks','Rechercher un bloc')} placeholder={t('Search blocks','Rechercher un bloc')}
        value={search} onChange={e=>find(e.target.value)}/></div>
      {matches&&!matches.some(Boolean)&&<div className="wr-empty" role="status">
        {t('No matching blocks.','Aucun bloc trouvé.')}
        <button type="button" onClick={()=>find('')}><X size={14}/>{t('Clear search','Effacer la recherche')}</button>
      </div>}
      <nav aria-label={t('Document outline','Plan du document')}>
        {blocks.map((b,i)=>{
          const title=b.text.trim()||b.alt||blockName(b.kind)
          const info=structure[i]
          if(matches&&!matches[i])return null
          return <button type="button" key={b.id} aria-pressed={i===active} data-kind={b.kind}
            onClick={()=>{act(b);focus(i)}} title={title.slice(0,160)}>
            <small className="wr-order">{String(i+1).padStart(2,'0')}</small>
            {info?.starts&&<small className="wr-part">{partNames[info.part][fr?1:0]}</small>}
            {b.print?.bookmark&&<small title={b.print.bookmark}><Bookmark size={13}/></small>}<span>{title.slice(0,100)}</span>
          </button>
        })}
      </nav>
      {item&&<div className="wr-shift">
        {button(t('Move selection up','Monter la sélection'),ArrowUp,()=>move(active,active-1),active===0)}
        {button(t('Move selection down','Descendre la sélection'),ArrowDown,()=>move(active,active+1),active===blocks.length-1)}
        <small>{blocks.length} / {limit}</small>
      </div>}
    </>,outline)}
    {inspector && !item && createPortal(<div className="wr-empty">
      <p>{t('The page has no blocks.','Cette page ne contient aucun bloc.')}</p>
      <button type="button" onClick={()=>add(0,'paragraph')}><Plus size={14}/>{t('Add paragraph','Ajouter un paragraphe')}</button>
    </div>,inspector)}
    {inspector&&item&&createPortal(<div className="wr-selected">
      <div className="wr-active-line">
        {text?<Type size={15}/>:<ListTree size={15}/>}
        <strong>{blockName(item.kind)} {active+1}</strong>
        {button(t('Locate block','Localiser le bloc'),Search,()=>focus(active))}
        {button(t('Duplicate selection','Dupliquer la sélection'),Copy,()=>add(active+1,item.kind,item),max)}
      </div>
      {text && <div className="bk-pair"><label>{t('Block type','Type de bloc')}
        <select value={item.kind} onChange={e=>patch(item,{kind:e.target.value as Block['kind'],tone:undefined})}>
          {options(articleKinds.filter(k=>textKinds.includes(k)))}</select>
      </label>
      <label>{t('Alignment','Alignement')}
        <select value={item.align||'left'} onChange={e=>patch(item,{align:e.target.value as Block['align']})}>
          <option value="left">{t('Left','Gauche')}</option><option value="center">{t('Centre','Centre')}</option>
          <option value="right">{t('Right','Droite')}</option><option value="justify">{t('Justify','Justifié')}</option>
        </select>
      </label></div>}
      {book&&<BookBlockTools block={item} fr={fr} full={max} accent={structure[active].accent}
        patch={print=>patch(item,{print})} insert={next=>add(active+1,next.kind,next)}/>}
    </div>,inspector)}
    {ribbon&&createPortal(<div className="ab-ribbon">
      {design&&<Group label={t('Document typography','Typographie du document')}>
        <Command label={t('Editorial','Éditorial')} icon={BookOpen} title={t('Serif with generous leading throughout','Police à empattements et interligne ample')} onClick={()=>typeset('serif',165)}/>
        <Command label={t('Modern','Moderne')} icon={LetterText} title={t('Sans serif throughout','Police sans empattements')} onClick={()=>typeset('sans',150)}/>
        <Command label="Compact" icon={Rows3} title={t('Sans serif with tight leading throughout','Police sans empattements et interligne serré')} onClick={()=>typeset('sans',125)}/>
      </Group>}
      <Group label={t('Text','Texte')}>
      <div className="ab-controls" role="toolbar" aria-label={t('Typography','Typographie')}>
        {button(t('Undo body edit','Annuler la modification'),Undo2,()=>travel(true),!undo.current.length)}
        {button(t('Redo body edit','Rétablir la modification'),Redo2,()=>travel(false),!redo.current.length)}
        <i/>
        <select aria-label={t('Block style','Style de bloc')} value={item?.kind||''} disabled={!text}
          onChange={e=>patch(item,{kind:e.target.value as Block['kind'],tone:undefined})}>
          {options(text?articleKinds.filter(k=>textKinds.includes(k)):item?[item.kind]:[])}</select>
        <select disabled={!text} aria-label={t('Typeface','Police')} value={item?.font||''}
          onChange={e=>patch(item,{font:e.target.value as Block['font'] || undefined})}>
          <option value="">{t('Default','Défaut')}</option><option value="serif">Serif</option><option value="sans">Sans</option><option value="mono">Mono</option>
        </select>
        <select disabled={!text} value={item?.size||defaultSize} aria-label={t('Block font size','Taille du bloc')}
          onChange={e=>patch(item,{size:Number(e.target.value)})}>
          {[12,14,16,17,18,20,22,23,24,26,28,30,32,36,40,44,48,56,64,72,80,96].map(n=><option key={n}>{n}</option>)}
        </select>
        <i/>
        {style('bold',Bold,t('Bold','Gras'))}{style('italic',Italic,t('Italic','Italique'))}{style('underline',Underline,t('Underline','Souligné'))}
        {style('strike',Strikethrough,t('Strikethrough','Barré'))}
        {(['ink','highlight'] as const).map(k=>{
          const colour=existing?.[k] || (k==='ink'?'#154b44':'#ffe299')
          const name=k==='ink'?t('Text colour','Couleur du texte'):t('Highlight colour','Surlignage')
          return <label className="ab-swatch" title={name} key={k}>{k==='ink'?<b>A</b>:<Highlighter size={15}/>}
            <em style={{background:colour}}/><input aria-label={name} type="color" value={colour} disabled={!text}
              onChange={e=>mark({[k]:e.target.value})}/></label>
        })}
        {button(t('Clear formatting','Retirer les styles'),Eraser,()=>mark(clear),!text)}
        <Command icon={CodeXml} label={t('Source','Source')} active={source} onClick={()=>raw(!source)}/>
        <StudioHelp fr={fr} title={t('Formatting text','Mise en forme')}>
          {t('Select words to format them, or place the cursor in a block to style it all. Enter adds a new paragraph. Shift + Enter inserts a line. Choose Featured image on a photo to use it in the sharing preview.',
            'Sélectionnez les mots à modifier ou placez le curseur pour appliquer un style au bloc entier. Entrée ajoute un paragraphe et Maj + Entrée une ligne. Choisissez Image à la une pour le partage.')}
        </StudioHelp>
      </div>
      </Group>
      <Group label={t('Paragraph','Paragraphe')}>
      <div className="ab-controls" role="toolbar" aria-label={t('Layout and insert','Disposition et insertion')}>
        {([['left',AlignLeft,'Left','Gauche'],['center',AlignCenter,'Centre','Centre'],['right',AlignRight,'Right','Droite'],['justify',AlignJustify,'Justify','Justifier']] as const).map(([v,Icon,en,f])=>
          button(t(en,f),Icon,()=>patch(item,{align:v}),!text,(item?.align||'left')===v))}
        <select disabled={!text} title={t('Line spacing','Interligne')} aria-label={t('Line spacing','Interligne')} value={item?.leading||''}
          onChange={e=>patch(item,{leading:Number(e.target.value)||undefined})}>
          <option value="">Auto</option>{[100,115,125,140,150,165,180,200,220,240].map(v=><option key={v} value={v}>{v/100}</option>)}
        </select>
        <i/>
        <label className="ab-case" title={t('Change case','Modifier la casse')}><CaseSensitive size={18}/>
          <select disabled={!text} aria-label={t('Change case','Modifier la casse')} value="" onChange={e=>{
            const r=target(),changed=changeRichCase(item.text,item.runs||[],r.from,r.to,e.target.value as LetterCase)
            if(Array.from(changed.text).length<=16000) {
              patch(item,{text:changed.text,runs:changed.runs,rich:true});focus(active,{from:r.from,to:changed.to})
            }
          }}><option value="" disabled>Aa</option><option value="upper">ABC</option><option value="lower">abc</option><option value="title">Abc Def</option></select>
        </label>
        <select disabled={!text} aria-label={t('Selection size','Taille de la sélection')} value={existing?.scale||100}
          onChange={e=>mark({scale:+e.target.value===100?undefined:+e.target.value})}>
          {[50,70,80,90,100,110,125,150,175,200,250,300].map(v=><option key={v} value={v}>{v}%</option>)}
        </select>
        {button(t('Superscript','Exposant'),Superscript,()=>mark({script:existing?.script==='super'?undefined:'super'}),!text,existing?.script==='super')}
        {button(t('Subscript','Indice'),Subscript,()=>mark({script:existing?.script==='sub'?undefined:'sub'}),!text,existing?.script==='sub')}
        {button(t('Insert link','Ajouter un lien'),Link2,()=>toggle('link'),!text,!!existing?.href)}
        {existing?.href && button(t('Remove link','Retirer le lien'),Unlink,()=>mark({href:undefined}))}
      </div></Group>
      <Group label={t('Insert','Insertion')}><div className="ab-controls">
        {addIcon('list',List)}{addIcon('ordered',ListOrdered)}{addIcon('image',ImagePlus)}{addIcon('table',Table2)}
        {addIcon('callout',MessageSquareQuote)}{addIcon('equation',Sigma)}{addIcon('divider',Minus)}
      </div>
      </Group>
    </div>,ribbon)}
    {link && <div className="ab-link ab-controls">
        <input autoFocus aria-label={t('Link text','Texte du lien')} value={link.label} onChange={e=>prompt({...link,label:e.target.value})}/>
        <input type="url" placeholder="https://" aria-label={t('Link URL','URL du lien')} value={link.url} onChange={e=>prompt({...link,url:e.target.value})}/>
        <button type="button" onClick={saveLink} disabled={!link.label.trim()||!articleURL(link.url)}>{t('Apply link','Appliquer')}</button>
        <button type="button" onClick={()=>prompt(undefined)}>{t('Cancel','Annuler')}</button>
      </div>}
    {sheets.map((sheet,page)=><section className="wr-sheet" key={page} data-page={page+1}>
    {page===0&&children}
    {sheet.map(({block:b,index:i})=>{
      const info=structure[i]
      const n=i+1
      const update=(p:Partial<Block>)=>patch(b,p)
      return <div key={b.id} data-kind={b.kind} data-tone={b.kind==='callout'?b.tone||'info':undefined} className="ab-block" data-book-role={b.print?.role} data-book-rule={b.print?.rule} data-columns={book?b.print?.columns||layout?.columns:undefined}
        style={info?{'--book-accent':info.accent} as React.CSSProperties:undefined} data-active={active===i}
        onFocus={()=>act(b)} onClick={()=>act(b)}
        onDragOver={e=>{if(drag.current){e.preventDefault();highlight(e.currentTarget)}}}
        onDrop={e=>{if(drag.current){e.preventDefault();if(b.id!==drag.current)move(blocks.findIndex(x=>x.id===drag.current),i);highlight(null);drag.current=''}}}>
        <span className="ab-grip" title={t('Drag to reorder','Faire glisser')} draggable onDragStart={e=>{
          e.dataTransfer.setData('text/plain',b.id);drag.current=b.id;e.dataTransfer.effectAllowed='move'
        }} onDragEnd={()=>{drag.current='';highlight(null)}}><GripVertical size={16}/></span>
        {info?.starts&&<div className="bk-part">{partNames[info.part][fr?1:0]}</div>}
        {info?.label&&<span className="bk-number">{info.label}</span>}
        {info?.marker&&<span className="bk-mark">{info.marker}</span>}
        {textKinds.includes(b.kind)?<>
          {b.kind==='callout' && <select aria-label={t('Callout tone','Type d’encadré')} value={b.tone||'info'} onChange={e=>patch(b,{tone:e.target.value as Block['tone']})}>
            {['info','success','warning','note'].map((v,i)=><option key={v} value={v}>{(fr?['Info','Réussite','Attention','Note']:['Info','Success','Warning','Note'])[i]}</option>)}
          </select>}
          {source?<textarea className="wr-source" aria-label={blockName(b.kind)+' '+n} value={b.text} maxLength={16000}
            placeholder={blockName(b.kind)+'…'} onChange={e=>{
              const text=e.currentTarget.value
              patch(b,{text,runs:reviseRichText(b.runs||[],b.text,text)},true)
            }}/>:<RichField locale={locale} block={b} label={blockName(b.kind)+' '+n} placeholder={b.kind==='paragraph'?t('Start writing…','Commencez à écrire…'):blockName(b.kind)+'…'}
            edit={p=>patch(b,p,true)} select={select} hotkey={toggle} split={r=>split(b,r,i)}/>}
        </>:b.kind==='table'?<TableEdit b={b} patch={update} fr={fr} n={n}/>:
          b.kind==='equation'?<EquationEdit b={b} patch={update} fr={fr} n={n}/>:
          mediaKinds.includes(b.kind)||b.kind==='button'?<MediaEdit b={b} patch={update} fr={fr} n={n}/>:
          b.kind==='divider'?<hr/>:<div className="ab-break">{blockName('pagebreak')}</div>}
        <div className="ab-actions ab-controls">
          {button(t('Move block '+n+' up','Monter le bloc '+n),ArrowUp,()=>move(i,i-1),!i)}
          {button(t('Move block '+n+' down','Descendre le bloc '+n),ArrowDown,()=>move(i,i+1),i+1===blocks.length)}
          {button(t('Duplicate block ','Dupliquer le bloc ')+n,Copy,()=>add(i+1,b.kind,b),max)}
          {button(t('Remove block ','Supprimer le bloc ')+n,Trash2,()=>ask(b.id))}
        </div>
        {removal===b.id && <div className="ab-controls"><span>{t('Remove this block?','Supprimer ce bloc ?')}</span>
          <button type="button" onClick={()=>ask('')}>{t('Cancel','Annuler')}</button>
          <button type="button" onClick={()=>{change(blocks.filter(x=>x.id!==b.id));focus(Math.max(0,i-1))}}>{t('Remove','Supprimer')}</button>
        </div>}
      </div>
    })}
    {page===sheets.length-1&&<div className="ab-add ab-controls">
      <select aria-label={t('New block type','Type du nouveau bloc')} value={kind}
        onChange={e=>choose(e.target.value as Block['kind'])}>{options(articleKinds)}</select>
      <button type="button" disabled={max} onClick={()=>add(blocks.length,kind)}><Plus/>{t('Add block','Ajouter un bloc')}</button>
      <small role="status">{max?t(limit+' blocks used',limit+' blocs utilisés'):notice}</small>
    </div>}
    </section>)}
  </div>
}
