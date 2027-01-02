import { ActionIcon } from '../../ui/ActionIcon'
import { withCorrection } from '../spelling/correction'
import { usePolicy } from '../../app/Policy'
import { blockIcons, BlockProperties, blockSizes, choices, defaultFontSize, spacing } from './BlockProperties'
import { InspectorFold } from '../editor/InspectorFold'
import { Group,Command } from '../editor/Workflow'
import { BookBlockTools } from './BookTools'
import { bookStructure, editorialMargins, fullPagePhoto, type BookLayout, partNames } from './bookDesign.ts'
import {coverSize} from './bookCover.ts'
import { createPortal } from 'react-dom'
import { sheetsOf, pageInfo, moveLayer, withLabels, pageLabels, type Update } from './documentPages.ts'
import { DocumentOutline } from './DocumentOutline'
import { InlineInsert } from './InlineInsert'
import { splitText, joinText, pasteText, type FlowEdit } from './writingFlow.ts'
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import {
  AudioLines, AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowUp, Bold, BookOpen, CaseSensitive, LetterText, Rows3,
  ListTree, Search, Type, X, CodeXml, Copy, Eraser, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered,
  MessageSquareQuote, Minus, Plus, Redo2, Sigma, Strikethrough, Subscript, Superscript,
  Table2, Trash2, Underline, Undo2, Unlink, type LucideIcon,
} from 'lucide-react'
import { articleKinds, articleLimit, bookLimit, articleURL, makeBlock, textKinds, type Block } from './articleText.ts'
import { applyRichStyle, changeRichCase, reviseRichText, type RichStyle, type LetterCase } from '../typography/richStyle.ts'
import { ArticleBlock, type BlockActions } from './ArticleBlock'
import { MediaInsert } from './MediaInsert'
import { labels, Reader } from './ArticleElements'
import { cursor, selectText, type SelectionRange } from './RichField'
import { StudioHelp } from '../workspace/StudioHelp'
import './articleBody.css'

import type { Correction } from './WritingProof'
type BodySession = {blocks:Block[]; undo:Block[][]; redo:Block[][]; id:string; range:SelectionRange}
export type BodyCommands = {
  snapshot:()=>BodySession
  restoreCaret:()=>void
  jump:(index:number)=>void
  insertImage:()=>void
  active:number
  correct:(item:Correction,replacement:string)=>void
  locateCorrection:(item:Correction)=>void
}
type Props = {
  resume?:BodySession; commands?:Ref<BodyCommands>; contents?:()=>void; inspect?:()=>void
  header?:{title:string;excerpt:string;edit:(props:{title?:string;excerpt?:string})=>void}
  ribbon?:HTMLDivElement|null;design?:boolean
  notes?:{value:string;change?:(value:string)=>void}
  layout?:BookLayout; locale?:'fr'|'en'; book?:boolean; outline?:HTMLDivElement|null; inspector?:HTMLDivElement|null
  blocks:Block[]; onChange:(blocks:Block[])=>void; fr:boolean; readOnly?:boolean; children?:ReactNode }
type Change = RichStyle & { href?:string }
const clear:Change={bold:undefined,italic:undefined,underline:undefined,strike:undefined,script:undefined,scale:undefined,highlight:undefined,ink:undefined,href:undefined}
export function ArticleBody({resume,commands,contents,inspect,header,ribbon,design,notes,blocks,onChange,fr,readOnly,children,book,layout,outline,inspector,locale=fr?'fr':'en'}:Props) {
  const [source,raw]=useState(false)
  const [anchor,menu]=useState<HTMLElement|null>(null)
  const t=(en:string,f:string)=>fr?f:en
  const [kind,choose]=useState<Block['kind']>('paragraph')
  const [intro,selectIntro]=useState<'title'|'excerpt'>()
  const [id,setId]=useState(resume?.id??blocks[0]?.id)
  const [range,setRange]=useState<SelectionRange>(resume?.range??{from:0,to:0})
  function select(r:SelectionRange) {
    setRange(prev=>prev.from===r.from&&prev.to===r.to?prev:r)
  }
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
  const [media,stageMedia]=useState<{block:Block;at:number;caret?:SelectionRange;replace?:boolean;remaining:number}>()
  const [removal,ask]=useState('')
  const [link,prompt]=useState<{label:string;url:string;from:number;to:number}>()
  const drag=useRef('')
  const root=useRef<HTMLDivElement>(null)
  const undo=useRef<Block[][]>(resume?.undo??[]),redo=useRef<Block[][]>(resume?.redo??[])
  const last=useRef({id:'',time:0})
  const active=Math.max(0,blocks.findIndex(b=>b.id===id))
  const item=blocks[active]
  const Icon=item&&blockIcons[item.kind]
  const text=item && !intro && !source && textKinds.includes(item.kind)
  const limit=book?bookLimit:articleLimit
  const max=blocks.length>=limit
  const existing=item?.runs?.find(r=>r.from<=range.from && r.to>range.from)
  const structure=useMemo(()=>book?bookStructure(blocks,locale==='fr',layout):[],[book,blocks,locale,layout])
  const sheets=useMemo(()=>sheetsOf(blocks,structure),[blocks,structure])
  const blockName=(k:Block['kind'])=>labels[k][fr?1:0]
  const field=()=>root.current?.querySelector<HTMLElement>('.ab-block[data-active=true] .ab-field')
  const act=(block:Block)=>{
    if(intro)selectIntro(undefined)
    inspect?.()
    if(intro||block.id!==id)inspector?.closest('#wr-properties')?.scrollTo(0,0)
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
    const target=Math.max(0,Math.min(active,next.length-1))
    if(next[target]) {
      act(next[target])
      const at=next[target].text.length
      pending.current={index:target,r:{from:at,to:at}}
    }
    onChange(next)
  }
  function patch(block:Block,values:Partial<Block>,typing=false) {
    const updated={...block,...values}
    if (updated.runs && updated.runs.length>1000) {say(t('Split this block before adding more styles.','Scindez ce bloc avant de poursuivre.'));return}
    change(blocks.map(b=>b.id===block.id?updated:values.featured && b.featured?{...b,featured:false}:b),typing?block.id:'')
  }
  // Refresh commands before moving focus. A row that did not re-render must
  // still edit the current draft, including after undo, insert and reorder.
  const currentActions:BlockActions={
    act,patch,replace:replacePhoto,menu:openMenu,select,toggle,boundary,paste,convert,highlight,
    split:(i,r,page)=>commit(splitText(blocks,i,r,page)),
    drop:i=>{
      const from=blocks.findIndex(b=>b.id===drag.current)
      if(from!==i)move(from,i)
      highlight(null)
      drag.current=''
    },
  }
  const actions=useRef(currentActions)
  useLayoutEffect(()=>{actions.current=currentActions})
  const pending=useRef<{index:number;r?:SelectionRange}|null>(null)
  // Place the next caret as soon as React commits. Waiting a frame can
  // send the next keystroke into the former paragraph on a fast keyboard.
  useLayoutEffect(()=>{
    const task=pending.current
    if(task){pending.current=null;focus(task.index,task.r)}
  },[blocks])
  function focus(index:number,r?:SelectionRange) {
    const row=root.current?.querySelector<HTMLElement>('[data-block-index="'+index+'"]')
    const box=row?.querySelector<HTMLElement>('.ab-field')
    const control=box||row?.querySelector<HTMLElement>('textarea, input:not([type=file]), .ab-media button, .ab-table-edit button')||row
    control?.focus({preventScroll:true})
    if(r&&box){selectText(box,r);select(r)}
    if(!row)return
    if(!r)row.scrollIntoView({block:'nearest',inline:'nearest'})
    else {
      const sel=window.getSelection()
      const rect=sel?.rangeCount?sel.getRangeAt(0).getBoundingClientRect():undefined
      const scroller=row.closest<HTMLElement>(matchMedia('(max-width:1100px)').matches?'.ar-scroll':'.ar-story')
      if(!scroller)return
      const viewport=scroller.getBoundingClientRect()
      const caret=rect?.height?rect:(box||row).getBoundingClientRect()
      if(caret.bottom>viewport.bottom-20)scroller.scrollTop+=caret.bottom-viewport.bottom+32
      else if(caret.top<viewport.top+12)scroller.scrollTop+=caret.top-viewport.top-24
    }
  }
  function jump(index:number,page=false) {
    if(!blocks[index]){if(!max)add(blocks.length,'paragraph');return}
    act(blocks[index])
    focus(index)
    if(page)root.current?.querySelector('[data-block-index="'+index+'"]')?.closest('.wr-sheet')?.scrollIntoView({block:'start'})
  }
  function commit({start,count,insert,index,offset}:FlowEdit) {
    if(blocks.length+insert.length-count>limit) {
      say(t('Up to '+limit+' blocks.',limit+' blocs maximum.'))
      return
    }
    const next=blocks.slice()
    next.splice(start,count,...insert)
    if(!next[index])return
    pending.current={index,r:{from:offset,to:offset}}
    act(next[index])
    change(next)
  }
  function boundary(i:number,direction:-1|1,merge:boolean) {
    if(merge) {
      const transaction=joinText(blocks,direction===-1?i-1:i)
      if(!transaction)return false
      commit(transaction)
      return true
    }
    let index=i+direction
    while(blocks[index]&&!textKinds.includes(blocks[index].kind))index+=direction
    if(!blocks[index])return false
    const at=direction===1?0:blocks[index].text.length
    act(blocks[index])
    focus(index,{from:at,to:at})
    return true
  }
  function paste(i:number,r:SelectionRange,value:string) {
    const transaction=pasteText(blocks[i],i,r,value,limit-blocks.length+1)
    if(transaction)commit(transaction)
    else say(t('This paste exceeds the document limit. Paste a shorter passage.','Limite du document dépassée. Collez un extrait plus court.'))
  }
  function update({blocks:next,index}:Update) {
    if(next.length>limit) {say(t('Up to '+limit+' blocks.',limit+' blocs maximum.'));return}
    if(next[index]){pending.current={index};act(next[index])}
    change(next)
  }
  function convert(kind:Block['kind']) {
    if(!rights.requireAccess('block.'+kind))return
    const print=kind==='image'||!item.print?.photoPage?item.print:{...item.print,photoPage:undefined}
    const b={...makeBlock(kind),id:item.id,print,groups:item.groups}
    commit({start:active,count:1,insert:[b],index:active,offset:0})
  }
  function insert(kind:Block['kind']) {
    if(!rights.requireAccess('block.'+kind))return
    menu(null)
    if(item.kind==='paragraph'&&!item.text&&kind!=='pagebreak'&&!item.print?.role)convert(kind)
    else if(kind==='pagebreak'&&text)commit(splitText(blocks,active,range,true))
    else add(active+1,kind)
  }
  function openMenu(i:number) {
    const row=root.current?.querySelector<HTMLElement>('[data-block-index="'+i+'"]')
    if(!row)return
    act(blocks[i])
    menu(row.querySelector<HTMLElement>('.ab-field')||row)
  }
  function add(index:number,k:Block['kind'],copy?:Block) {
    if (max||!rights.requireAccess('block.'+k)) return
    const block=makeBlock(k)
    const next=[...blocks]
    next.splice(index,0,copy?(copy.id===item?.id?withLabels({...copy,id:block.id,featured:undefined}):{...copy,id:block.id,featured:undefined}):
      blocks[index-1]?.groups&&k!=='pagebreak'?{...block,groups:blocks[index-1].groups}:block)
    pending.current={index};act(block);change(next)
  }
  function move(from:number,to:number) {
    if(!blocks[from]||!blocks[to]) return
    const result=moveLayer(pageInfo(sheets,structure),from,to,!!book)
    if(result)update(result)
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
  function mark(delta:Change,restore=true) {
    if (!text) return
    const r=target()
    if (!r.to) {say(t('Write a few words first.','Écrivez quelques mots.'));return}
    select(r)
    patch(item,{rich:true,runs:applyRichStyle(item.runs||[],r.from,r.to,delta)})
    if(restore)pending.current={index:active,r}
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
    prompt(undefined);pending.current={index:active,r:{from:link.from,to}}
  }
  useEffect(()=>{
    const capture=()=>{
      const el=field()
      if (!el || el!==document.activeElement) return
      const r=cursor(el)
      if(r) select(r)
    }
    document.addEventListener('selectionchange',capture)
    return ()=>document.removeEventListener('selectionchange',capture)
  },[active])
  const rights=usePolicy()
  function requestMedia(kind:'image'|'audio') {
    if(max||!rights.requireAccess('block.'+kind))return
    const el=field()
    const caret=text?((el&&el===document.activeElement&&cursor(el))||range):undefined
    const split=caret&&caret.from===caret.to&&item.kind==='paragraph'&&caret.from>0&&caret.from<item.text.length
    stageMedia({block:makeBlock(kind),at:active,caret,remaining:limit-blocks.length-1-(split?1:0)})
  }
  function replacePhoto(at:number) {
    const block=blocks[at]
    if(block?.kind==='image'&&rights.requireAccess('block.image'))
      stageMedia({block,at,replace:true,remaining:0})
  }
  function placeMedia(block:Block,transcript?:string) {
    if(!media||!rights.requireAccess('block.'+block.kind))return
    const {at,caret}=media
    const current=blocks[at]
    if(!current)return
    if(media.replace) {
      if(block.id!==current.id)return
      patch(current,block)
      stageMedia(undefined)
      return
    }
    const clip={...block,groups:current.groups}
    const next=blocks.map(old=>clip.featured&&old.featured?{...old,featured:false}:old)
    let index=at+1
    if(caret&&caret.from===caret.to&&current.kind==='paragraph'&&current.text) {
      if(!caret.from)index=at
      else if(caret.from<current.text.length) {
        const edit=splitText(blocks,at,caret)
        next.splice(at,1,...edit.insert)
      }
    }
    next.splice(index,0,clip)
    if(transcript)next.splice(index+1,0,{...makeBlock('paragraph'),text:transcript,groups:current.groups})
    stageMedia(undefined)
    update({blocks:next,index})
  }
  useImperativeHandle(commands,()=>({
    jump,
    snapshot:()=>({blocks,undo:undo.current,redo:redo.current,id,range}),
    restoreCaret:()=>focus(active,range),
    active,
    locateCorrection:({index,id,from,to,original})=>{
      const old=blocks[index]
      if(readOnly||old?.id!==id||old.text.slice(from,to)!==original)return
      act(old)
      focus(index,{from,to})
    },
    correct:({index,id,from,to,original},replacement)=>{
      const old=blocks[index]
      if(readOnly||old?.id!==id||old.text.slice(from,to)!==original)return
      const value=old.text.slice(0,from)+replacement+old.text.slice(to)
      const runs=withCorrection({before:old.text,after:value,from,to},()=>reviseRichText(old.runs||[],old.text,value))
      if(value.length>16000||runs.length>1000){say(t('Split this block before applying.','Scindez ce bloc avant la correction.'));return}
      const adjust=(n:number)=>n<=from?n:n<to?from+replacement.length:n+replacement.length-(to-from)
      const caret=from+replacement.length
      pending.current={index,r:active===index?{from:adjust(range.from),to:adjust(range.to)}:{from:caret,to:caret}}
      act(old)
      patch(old,{text:value,runs})
    },
    insertImage:()=>{if(!readOnly)requestMedia('image')},
  }))
  if(readOnly) return <>{children}<Reader blocks={blocks} fr={fr} locale={locale}/></>
  const button=(label:string,Icon:LucideIcon,click:()=>void,disabled=false,pressed?:boolean,access?:string)=>
    <button key={label} type="button" data-access={access} title={label} aria-label={label} disabled={disabled} aria-pressed={pressed}
      onMouseDown={e=>e.preventDefault()} onClick={click}><ActionIcon icon={Icon} size={16}/></button>
  const options=(values:Block['kind'][])=>values.map(k=><option key={k} data-access={'block.'+k} value={k}>{blockName(k)}</option>)
  const addIcon=(k:Block['kind'],icon:LucideIcon)=>button(t('Insert ','Insérer ')+blockName(k),icon,()=>add(active+1,k),max,undefined,'block.'+k)
  const defaultSize=defaultFontSize(item?.kind)
  const headline=intro==='title'
  const introLabel=headline?t('Headline','Titre'):t('Excerpt','Extrait')
  const style=(k:string,Icon:LucideIcon,label:string)=>button(label,Icon,()=>toggle(k as 'bold'),!text,!!existing?.[k as 'bold'])
  return <div className="ab-editor" data-long={sheets.length>12} data-design={design} data-print={book?layout?.style:undefined} lang={locale} ref={root} onFocusCapture={e=>{
    const field=(e.target as HTMLElement).closest('.ar-headline,.ar-excerpt')
    if(field&&header){
      selectIntro(field.matches('.ar-headline')?'title':'excerpt')
      inspect?.()
      inspector?.closest('#wr-properties')?.scrollTo(0,0)
    }
  }} onKeyDown={e=>{
    if(e.nativeEvent.isComposing)return
    if(e.key==='Enter'&&!e.shiftKey&&(e.target as HTMLElement).closest('.ar-headline,.ar-excerpt')) {
      e.preventDefault()
      if((e.target as HTMLElement).closest('.ar-headline'))root.current?.querySelector<HTMLTextAreaElement>('.ar-excerpt textarea')?.focus()
      else jump(0)
      return
    }
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase()) && (e.target as HTMLElement).closest('.ab-block,.ab-ribbon')) {
      e.preventDefault();travel(e.key.toLowerCase()==='z'&&!e.shiftKey)
    }
  }}>
    {media&&<MediaInsert initial={media.block} fr={fr} position={media.at+(media.replace?1:2)} blocks={blocks}
      mode={media.replace?'replace':'insert'} remaining={media.remaining}
      close={()=>{
        stageMedia(undefined)
        if(media.caret)focus(media.at,media.caret)
      }} insert={placeMedia}/>}
    {outline&&createPortal(<DocumentOutline blocks={blocks} structure={structure} sheets={sheets}
      active={active} fr={fr} book={book} limit={limit} jump={jump} move={index=>move(active,index)}
      update={update} contents={contents} notes={!book?notes:undefined}
      article={!book&&!design&&header?{
        opening:()=>root.current?.querySelector<HTMLTextAreaElement>('.ar-headline textarea')?.focus(),
        addSection:()=>add(blocks.length,'h2'),intro:!!intro,
      }:undefined}/>,outline)}
    {anchor&&<InlineInsert anchor={anchor} choose={insert} fr={fr} close={restore=>{
      menu(null)
      if(restore)focus(active,range)
    }}/>}
    {notice&&<div className="wr-feedback" role="status">{notice}
      {button(t('Dismiss','Fermer'),X,()=>say(''))}
    </div>}
    {inspector&&intro&&header&&createPortal(<div className="wr-selected">
      <div className="wr-active-line">
        <Type size={15}/><strong>{introLabel}</strong>
        {button(t('Locate field','Localiser le champ'),Search,()=>root.current?.querySelector<HTMLElement>(headline?'.ar-headline textarea':'.ar-excerpt textarea')?.focus())}
      </div>
      <InspectorFold icon={LetterText} title={t('Text','Texte')} summary={header[intro].length+' / '+(headline?300:1000)}>
        <label>{headline?t('Title text','Texte du titre'):t('Short description','Description courte')}
          <textarea rows={headline?3:5} maxLength={headline?300:1000} value={header[intro]} onChange={e=>header.edit(
            headline?{title:e.target.value.replace(/[\r\n]/g,' ')}:{excerpt:e.target.value})}/>
        </label>
      </InspectorFold>
    </div>,inspector)}
    {inspector && !item && !intro && createPortal(<div className="wr-empty">
      <p>{t('The page has no blocks.','Cette page ne contient aucun bloc.')}</p>
      <button data-access="block.paragraph" type="button" onClick={()=>add(0,'paragraph')}><Plus size={14}/>{t('Add paragraph','Ajouter un paragraphe')}</button>
    </div>,inspector)}
    {inspector&&item&&!intro&&createPortal(<div className="wr-selected" data-kind={item.kind}>
      <div className="wr-active-line">
        <Icon size={15}/>
        <strong>{blockName(item.kind)} {active+1}</strong>
        {button(t('Locate block','Localiser le bloc'),Search,()=>focus(active))}
        {button(t('Duplicate selection','Dupliquer la sélection'),Copy,()=>add(active+1,item.kind,item),max)}
      </div>
      <BlockProperties replace={()=>replacePhoto(active)} b={item} fr={fr} n={active+1} patch={values=>patch(item,values)}
        source={source} run={existing} selection={range.from!==range.to} mark={delta=>mark(delta,false)}/>
      <InspectorFold title={t('Position','Position')} icon={ListTree} summary={(active+1)+' / '+blocks.length}>
        {item.kind!=='pagebreak'&&<div className="bk-pair">
          <button data-access="action.articles.move_up" type="button" disabled={!active} onClick={()=>move(active,active-1)}><ArrowUp/>{t('Move up','Monter')}</button>
          <button data-access="action.articles.move_down" type="button" disabled={active===blocks.length-1} onClick={()=>move(active,active+1)}><ArrowDown/>{t('Move down','Descendre')}</button>
        </div>}
        <button className="ar-danger" type="button" onClick={()=>{focus(active);ask(item.id)}}>
          <Trash2/>{t('Remove selection…','Supprimer la sélection…')}
        </button>
      </InspectorFold>
      {book&&<BookBlockTools part={structure[active].part} block={item} fr={fr} full={max} accent={structure[active].accent}
        patch={print=>patch(item,{print})} insert={next=>add(active+1,next.kind,next)}/>}
    </div>,inspector)}
    {ribbon&&createPortal(<div className="ab-ribbon">
      {design&&<Group label={t('Document typography','Typographie du document')}>
        <Command access="action.articles.serif_with_generous_leading_throughout" label={t('Editorial','Éditorial')} icon={BookOpen} title={t('Serif with generous leading throughout','Police à empattements et interligne ample')} onClick={()=>typeset('serif',165)}/>
        <Command access="action.articles.sans_serif_throughout" label={t('Modern','Moderne')} icon={LetterText} title={t('Sans serif throughout','Police sans empattements')} onClick={()=>typeset('sans',150)}/>
        <Command access="action.articles.sans_serif_with_tight_leading_throughout" label="Compact" icon={Rows3} title={t('Sans serif with tight leading throughout','Police sans empattements et interligne serré')} onClick={()=>typeset('sans',125)}/>
      </Group>}
      <Group label={t('Text','Texte')}>
      <div className="ab-controls" role="toolbar" aria-label={t('Typography','Typographie')}>
        {button(t('Undo body edit','Annuler la modification'),Undo2,()=>travel(true),!undo.current.length)}
        {button(t('Redo body edit','Rétablir la modification'),Redo2,()=>travel(false),!redo.current.length)}
        <i/>
        <select data-access="action.articles.block_style" aria-label={t('Block style','Style de bloc')} value={item?.kind||''} disabled={!text}
          onChange={e=>patch(item,{kind:e.target.value as Block['kind'],tone:undefined})}>
          {options(text?articleKinds.filter(k=>textKinds.includes(k)):item?[item.kind]:[])}</select>
        <select data-access="action.articles.typeface" disabled={!text} aria-label={t('Typeface','Police')} value={item?.font||''}
          onChange={e=>patch(item,{font:e.target.value as Block['font'] || undefined})}>
          <option value="">{t('Default','Défaut')}</option><option value="serif">Serif</option><option value="sans">Sans</option><option value="mono">Mono</option>
        </select>
        <select data-access="action.articles.block_font_size" disabled={!text} value={item?.size||defaultSize} aria-label={t('Block font size','Taille du bloc')}
          onChange={e=>patch(item,{size:Number(e.target.value)})}>
          {choices(blockSizes,item?.size).map(n=><option key={n}>{n}</option>)}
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
        <Command access="action.articles.source" icon={CodeXml} label={t('Source','Source')} active={source} onClick={()=>raw(!source)}/>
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
        <select data-access="action.articles.line_spacing" disabled={!text} title={t('Line spacing','Interligne')} aria-label={t('Line spacing','Interligne')} value={item?.leading||''}
          onChange={e=>patch(item,{leading:Number(e.target.value)||undefined})}>
          <option value="">Auto</option>{choices(spacing,item?.leading).map(v=><option key={v} value={v}>{v/100}</option>)}
        </select>
        <i/>
        <label className="ab-case" title={t('Change case','Modifier la casse')}><CaseSensitive size={18}/>
          <select data-access="action.articles.change_case" disabled={!text} aria-label={t('Change case','Modifier la casse')} value="" onChange={e=>{
            const r=target(),changed=changeRichCase(item.text,item.runs||[],r.from,r.to,e.target.value as LetterCase)
            if(Array.from(changed.text).length<=16000) {
              patch(item,{text:changed.text,runs:changed.runs,rich:true});pending.current={index:active,r:{from:r.from,to:changed.to}}
            }
          }}><option value="" disabled>Aa</option><option value="upper">ABC</option><option value="lower">abc</option><option value="title">Abc Def</option></select>
        </label>
        <select data-access="action.articles.selection_size" disabled={!text} aria-label={t('Selection size','Taille de la sélection')} value={existing?.scale||100}
          onChange={e=>mark({scale:+e.target.value===100?undefined:+e.target.value})}>
          {[50,70,80,90,100,110,125,150,175,200,250,300].map(v=><option key={v} value={v}>{v}%</option>)}
        </select>
        {button(t('Superscript','Exposant'),Superscript,()=>mark({script:existing?.script==='super'?undefined:'super'}),!text,existing?.script==='super')}
        {button(t('Subscript','Indice'),Subscript,()=>mark({script:existing?.script==='sub'?undefined:'sub'}),!text,existing?.script==='sub')}
        {button(t('Insert link','Ajouter un lien'),Link2,()=>toggle('link'),!text,!!existing?.href)}
        {existing?.href && button(t('Remove link','Retirer le lien'),Unlink,()=>mark({href:undefined}))}
      </div></Group>
      <Group label={t('Insert','Insertion')}><div className="ab-controls">
        {button(t('Insert a block','Insérer un bloc'),Plus,()=>item?openMenu(active):add(0,'paragraph'),max)}
        {addIcon('list',List)}{addIcon('ordered',ListOrdered)}{button(t('Insert Image','Insérer Image'),ImagePlus,()=>requestMedia('image'),max,undefined,'block.image')}
        {button(t('Insert voice excerpt','Insérer un extrait vocal'),AudioLines,()=>requestMedia('audio'),max,undefined,'block.audio')}{addIcon('table',Table2)}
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
    {book&&fullPagePhoto(sheets[0]?.[0]?.block)&&children&&<section className="wr-sheet" data-page="">{children}</section>}
    {sheets.map((sheet,page)=><section className="wr-sheet" key={page} data-page={structure[sheet[0]?.index]?.folio??page+1}
      data-photo-page={book&&fullPagePhoto(sheet[0]?.block)||undefined}
      data-custom-margins={book&&!!layout?.margins}
      style={book&&layout?{...editorialMargins(layout,page),
        '--book-photo-ratio':coverSize(layout.paper||'A4',0).trim+' / '+coverSize(layout.paper||'A4',0).height} as CSSProperties:undefined}>
    {page===0&&!fullPagePhoto(sheet[0]?.block)&&children}
    {sheet.map(({block:b,index:i})=>{
      const info=structure[i]
      const n=i+1
      const division=info&&(info.starts||info.division)?
        [info.starts&&partNames[info.part][locale==='fr'?1:0],info.division].filter(Boolean).join(' · '):undefined
      return <ArticleBlock key={b.id} block={b} index={i} active={active===i} full={max}
        locale={locale} fr={fr} source={source} drag={drag} actions={actions}
        columns={book?b.print?.columns||layout?.columns:undefined} accent={info?.accent}
        division={division} marker={info?.marker} label={info?.label}>
        {(active===i||removal===b.id)&&<>
        {active===i&&<div className="ab-actions ab-controls">
          {button(t('Move block '+n+' up','Monter le bloc '+n),ArrowUp,()=>move(i,i-1),!i||b.kind==='pagebreak')}
          {button(t('Move block '+n+' down','Descendre le bloc '+n),ArrowDown,()=>move(i,i+1),i+1===blocks.length||b.kind==='pagebreak')}
          {button(t('Duplicate block ','Dupliquer le bloc ')+n,Copy,()=>add(i+1,b.kind,b),max)}
          {button(t('Remove block ','Supprimer le bloc ')+n,Trash2,()=>ask(b.id))}
        </div>}
        {removal===b.id && <div className="ab-controls"><span>{t('Remove this block?','Supprimer ce bloc ?')}</span>
          <button type="button" onClick={()=>ask('')}>{t('Cancel','Annuler')}</button>
          <button type="button" onClick={()=>{
            const index=Math.max(0,i-1)
            const next=blocks.filter(x=>x.id!==b.id)
            if(book&&sheet[0]?.index===i&&next[i]&&sheet.length>1&&next[i].kind!=='pagebreak')
              next[i]=withLabels(next[i],pageLabels(b))
            if(next[index]){pending.current={index};act(next[index])}
            change(next)
          }}>{t('Remove','Supprimer')}</button>
        </div>}
        </>}
      </ArticleBlock>
    })}
    {page===sheets.length-1&&<div className="ab-add ab-controls">
      <select data-access="tool.blocks" aria-label={t('New block type','Type du nouveau bloc')} value={kind}
        onChange={e=>choose(e.target.value as Block['kind'])}>{options(articleKinds)}</select>
      <button data-access="tool.blocks" type="button" disabled={max} onClick={()=>add(blocks.length,kind)}><Plus/>{t('Add block','Ajouter un bloc')}</button>
      <small>{max?t(limit+' blocks used',limit+' blocs utilisés'):t('Enter for a paragraph · / to insert','Entrée pour écrire · / pour insérer')}</small>
    </div>}
    </section>)}
  </div>
}
