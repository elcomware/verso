import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { richCSS, reviseRichText } from '../../richStyle.ts'
import { richParts, type Block } from './articleText.ts'
import { blockStyle } from './ArticleElements'

export type SelectionRange = {from:number;to:number}
export function cursor(el:HTMLElement): SelectionRange | undefined {
  const sel=window.getSelection()
  if (!sel?.rangeCount) return
  const r=sel.getRangeAt(0)
  if (!el.contains(r.commonAncestorContainer)) return
  const pre=document.createRange()
  pre.selectNodeContents(el)
  pre.setEnd(r.startContainer,r.startOffset)
  const from=pre.toString().length
  return {from,to:from+r.toString().length}
}
export function selectText(el:HTMLElement, {from,to}:SelectionRange) {
  const point=(n:number):[Node,number]=>{
    const nodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    for (let a=nodes.nextNode();a;a=nodes.nextNode()) {
      const length=a.textContent?.length||0
      if(n<=length) return [a,n]
      n-=length
    }
    return [el,el.childNodes.length]
  }
  const range=document.createRange()
  range.setStart(...point(from));range.setEnd(...point(to))
  const sel=window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
}

type Props={
  block:Block
  locale?:'en'|'fr'
  label:string
  placeholder:string
  edit:(changes:Partial<Block>)=>void
  select:(range:SelectionRange)=>void
  split:(range:SelectionRange)=>void
  hotkey:(name:'bold'|'italic'|'underline'|'link')=>void
}
export function RichField({block:b,locale,label,placeholder,edit,select,split,hotkey}:Props) {
  const box=useRef<HTMLDivElement>(null)
  const composing=useRef(false)
  const next=useRef<SelectionRange | undefined>(undefined)
  const previous=useRef<Block|null>(null)
  // Browser edits stay in one plaintext surface. Paint controlled text nodes
  // only at formatting boundaries and never insert pasted markup.
  useLayoutEffect(()=>{
    const el=box.current!
    if (composing.current) return
    // Edits replace immutable blocks and style runs. Inactive fields therefore
    // need neither JSON serialization nor a textContent walk on every keypress.
    const prev=previous.current
    if (prev?.text===b.text && prev.runs===b.runs && !next.current) return
    previous.current=b
    const r=next.current || cursor(el)
    next.current=undefined
    const fields=richParts(b).map(({mark,value})=>{
      if (!mark) return document.createTextNode(value)
      const span=document.createElement('span')
      Object.assign(span.style,richCSS(mark))
      if (mark.href) {span.title=mark.href;span.className='ab-inline-link'}
      span.textContent=value
      return span
    })
    // Chromium moves a caret at the very end of a trailing newline back
    // onto the preceding line. Give that blank line a layout box without
    // adding a character to the document or its selection offsets.
    if (b.text.endsWith('\n')) fields.push(document.createElement('br'))
    el.replaceChildren(...fields)
    if (r && el===document.activeElement) selectText(el,r)
  })
  function update(text:string,pos:SelectionRange) {
    next.current=pos
    if (text.length>16000 && Array.from(text).length>16000) {
      box.current!.textContent=b.text
      previous.current=null
      select(pos)
      return
    }
    edit({text,runs:reviseRichText(b.runs||[],b.text,text)})
    select(pos)
  }
  function insert(text:string) {
    const r=cursor(box.current!)
    if(!r) return
    const to=r.from+text.length
    update(b.text.slice(0,r.from)+text+b.text.slice(r.to), {from:to,to})
  }
  function report() {
    const r=cursor(box.current!)
    if (r) select(r)
  }
  function input() {
    if (composing.current) return
    const el=box.current!, text=el.textContent||''
    update(text,cursor(el) || {from:text.length,to:text.length})
  }
  function key(e:KeyboardEvent) {
    if(e.nativeEvent.isComposing) return
    if(e.key==='Enter') {
      e.preventDefault()
      if (e.shiftKey || b.kind==='list' || b.kind==='ordered') insert('\n')
      else split(cursor(box.current!) || {from:b.text.length,to:b.text.length})
    }
    if(e.ctrlKey||e.metaKey) {
      const kind=({b:'bold',i:'italic',u:'underline',k:'link'} as const)[e.key.toLowerCase() as 'b']
      if(kind) {e.preventDefault();hotkey(kind)}
    }
  }
  return <div ref={box} lang={locale} aria-label={label} role="textbox" aria-multiline contentEditable="plaintext-only"
    suppressContentEditableWarning className="ab-field" style={blockStyle(b)} data-placeholder={placeholder}
    spellCheck onKeyDown={key} onMouseUp={report} onKeyUp={report} onFocus={report}
    onInput={input} onPaste={e=>{e.preventDefault();insert(e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n'))}}
    onDrop={e=>e.preventDefault()}
    onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false;input()}}/>
}
