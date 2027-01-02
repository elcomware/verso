import { memo, type ReactNode, type RefObject } from 'react'
import { GripVertical, Plus } from 'lucide-react'
import { reviseRichText } from '../typography/richStyle.ts'
import { mediaKinds, textKinds, type Block } from './articleText.ts'
import { labels, EquationEdit, MediaEdit, MediaPreview, TableEdit } from './ArticleElements'
import { RichField, type SelectionRange } from './RichField'

export type BlockActions = {
  replace:(index:number)=>void
  act:(block:Block)=>void
  patch:(block:Block,values:Partial<Block>,typing?:boolean)=>void
  menu:(index:number)=>void
  select:(range:SelectionRange)=>void
  toggle:(name:'bold'|'italic'|'underline'|'link')=>void
  split:(index:number,range:SelectionRange,page?:boolean)=>void
  boundary:(index:number,direction:-1|1,merge:boolean)=>boolean
  paste:(index:number,range:SelectionRange,value:string)=>void
  convert:(kind:Block['kind'])=>void
  highlight:(node:HTMLElement|null)=>void
  drop:(index:number)=>void
}
type Props = {
  block:Block;index:number;active:boolean;source:boolean;full:boolean
  fr:boolean;locale:'en'|'fr';columns?:number;accent?:string
  division?:string;label?:string;marker?:string
  actions:RefObject<BlockActions>;drag:RefObject<string>;children?:ReactNode
}

// Each row receives one immutable block and only its own page decorations.
// Event handlers read the latest commands instead of retaining old documents.
export const ArticleBlock=memo(function ArticleBlock({
  block:b,index:i,active,source,full,fr,locale,columns,accent,division,label,marker,actions,drag,children,
}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const n=i+1
  const name=labels[b.kind][fr?1:0]
  const update=(values:Partial<Block>)=>actions.current.patch(b,values)
  const edit=(values:Partial<Block>)=>actions.current.patch(b,values,true)
  return <div data-kind={b.kind} data-tone={b.kind==='callout'?b.tone||'info':undefined}
    className="ab-block" data-block-index={i} tabIndex={-1} data-book-role={b.print?.role}
    data-book-rule={b.print?.rule} data-columns={columns}
    style={accent?{'--book-accent':accent} as React.CSSProperties:undefined} data-active={active}
    onFocus={()=>actions.current.act(b)} onClick={()=>actions.current.act(b)}
    onDragOver={e=>{if(drag.current){e.preventDefault();actions.current.highlight(e.currentTarget)}}}
    onDrop={e=>{if(drag.current){e.preventDefault();actions.current.drop(i)}}}>
    {active&&!source&&<button data-access="tool.blocks" className="wr-insert" type="button"
      aria-label={t('Insert at block ','Insérer au bloc ')+n} title={t('Insert a block','Insérer un bloc')}
      disabled={full} onMouseDown={e=>e.preventDefault()} onClick={()=>actions.current.menu(i)}><Plus size={15}/></button>}
    <span className="ab-grip" title={t('Drag to reorder','Faire glisser')} draggable={b.kind!=='pagebreak'} onDragStart={e=>{
      e.dataTransfer.setData('text/plain',b.id);drag.current=b.id;e.dataTransfer.effectAllowed='move'
    }} onDragEnd={()=>{drag.current='';actions.current.highlight(null)}}><GripVertical size={16}/></span>
    {division&&<div className="bk-part">{division}</div>}
    {label&&<span className="bk-number">{label}</span>}
    {marker&&<span className="bk-mark">{marker}</span>}
    {textKinds.includes(b.kind)?<>
      {b.kind==='callout'&&<select data-access="action.articles.callout_tone" aria-label={t('Callout tone','Type d’encadré')} value={b.tone||'info'}
        onChange={e=>update({tone:e.target.value as Block['tone']})}>
        {['info','success','warning','note'].map((v,i)=><option key={v} value={v}>{(fr?['Info','Réussite','Attention','Note']:['Info','Success','Warning','Note'])[i]}</option>)}
      </select>}
      {source?<textarea className="wr-source" aria-label={name+' '+n} value={b.text} maxLength={16000}
        placeholder={name+'…'} onChange={e=>{
          const text=e.currentTarget.value
          edit({text,runs:reviseRichText(b.runs||[],b.text,text)})
        }}/>:<RichField locale={locale} block={b} label={name+' '+n}
        placeholder={b.kind==='paragraph'?t('Start writing…','Commencez à écrire…'):name+'…'}
        edit={edit} select={range=>actions.current.select(range)} hotkey={kind=>actions.current.toggle(kind)}
        split={(range,page)=>actions.current.split(i,range,page)}
        boundary={(direction,merge)=>actions.current.boundary(i,direction,merge)}
        menu={()=>actions.current.menu(i)} paste={(range,value)=>actions.current.paste(i,range,value)}
        shortcut={kind=>actions.current.convert(kind)}/>}
    </>:b.kind==='table'?<TableEdit b={b} patch={update} fr={fr} n={n}/>:
      b.kind==='equation'?<EquationEdit b={b} patch={update} fr={fr} n={n}/>:
      b.kind==='image'&&b.print?.photoPage?<MediaPreview b={b} fr={fr}/>:mediaKinds.includes(b.kind)||b.kind==='button'?<MediaEdit replace={()=>actions.current.replace(i)} b={b} patch={update} fr={fr} n={n}/>:
      b.kind==='divider'?<hr/>:<div className="ab-break">{name}</div>}
    {children}
  </div>
})
