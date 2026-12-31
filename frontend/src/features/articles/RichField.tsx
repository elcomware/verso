import { useEffectEvent, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { richCSS, reviseRichText } from '../typography/richStyle.ts'
import { richParts, type Block } from './articleText.ts'
import { blockStyle } from './ArticleElements'

export type SelectionRange = {from:number;to:number}
export function cursor(el:HTMLElement): SelectionRange | undefined {
  const sel=window.getSelection()
  if (!sel?.rangeCount) return
  const r=sel.getRangeAt(0)
  if (!el.contains(r.commonAncestorContainer)) return
  if (r.startContainer===el.firstChild && r.startContainer===r.endContainer &&
      r.startContainer.nodeType===Node.TEXT_NODE) return {from:r.startOffset,to:r.endOffset}
  const pre=document.createRange()
  pre.selectNodeContents(el)
  pre.setEnd(r.startContainer,r.startOffset)
  const from=pre.toString().length
  return {from,to:from+r.toString().length}
}
export function textRange(el:HTMLElement, {from,to}:SelectionRange) {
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
  return range
}
export function selectText(el:HTMLElement, selection:SelectionRange) {
  const range=textRange(el,selection)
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
  split:(range:SelectionRange,page?:boolean)=>void
  paste?:(r:SelectionRange,text:string)=>void
  boundary?:(direction:-1|1,merge:boolean)=>boolean
  menu?:()=>void
  shortcut?:(kind:Block['kind'])=>void
  hotkey:(name:'bold'|'italic'|'underline'|'link')=>void
}
export function RichField({block:b,locale,label,placeholder,edit,select,split,hotkey,paste,boundary,menu,shortcut}:Props) {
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
    const r=next.current
    next.current=undefined
    // The browser has already inserted or deleted plain text, including
    // composed input. Preserve its live text node and caret when it matches.
    if (!b.runs?.length && !b.text.endsWith('\n') && el.childNodes.length===1 &&
        el.firstChild?.nodeType===Node.TEXT_NODE && el.firstChild.nodeValue===b.text) {
      // Manual paste may replace a selection with exactly the same characters.
      if(r&&el===document.activeElement){
        const current=cursor(el)
        if(r.from!==current?.from||r.to!==current?.to)selectText(el,r)
      }
      return
    }
    paint(el,r||cursor(el))
  })
  function paint(el:HTMLDivElement,r?:SelectionRange) {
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
  }
  function update(text:string,pos:SelectionRange) {
    if (text.length>16000 && Array.from(text).length>16000) {
      const at=Math.min(pos.from,b.text.length)
      paint(box.current!,{from:at,to:at})
      select({from:at,to:at})
      return
    }
    next.current=pos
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
    if(!b.runs?.length && text===b.text && el.firstChild?.nodeType===Node.TEXT_NODE && el.childNodes.length===1)return
    update(text,cursor(el) || {from:text.length,to:text.length})
  }
  function enter(r:SelectionRange,line:boolean,page=false) {
    const list=b.kind==='list'||b.kind==='ordered'
    const endList=!b.text||(b.text.endsWith('\n')&&r.from===b.text.length)
    if(!page&&(line||list&&!endList)) insert('\n')
    else split(r,page)
  }
  function onBoundary(name:string,r:SelectionRange) {
    if(!boundary||r.to!==r.from)return false
    if(!r.from&&(name==='Backspace'||name==='ArrowLeft'||name==='ArrowUp'))
      return boundary(-1,name==='Backspace')
    if(r.from===b.text.length&&(name==='Delete'||name==='ArrowRight'||name==='ArrowDown'))
      return boundary(1,name==='Delete')
    return false
  }
  function key(e:KeyboardEvent) {
    if(e.nativeEvent.isComposing || composing.current) return
    if(!e.ctrlKey&&!e.metaKey&&e.key.length===1&&e.key!==' '&&e.key!=='/')return
    const r=cursor(box.current!)||{from:b.text.length,to:b.text.length}
    if(e.key==='Enter') {
      e.preventDefault()
      enter(r,e.shiftKey,e.ctrlKey||e.metaKey)
      return
    }
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey) {
      if(!e.shiftKey&&onBoundary(e.key,r)) {e.preventDefault();return}
      if(menu&&e.key==='/'&&!b.text) {e.preventDefault();menu();return}
      if(shortcut&&e.key===' '&&r.to===r.from&&r.from===b.text.length&&b.kind==='paragraph') {
        const kind=({'#':'h2','##':'h2','###':'h3','>':'quote','-':'list','*':'list','1.':'ordered'} as const)[b.text as '#']
        if(kind) {e.preventDefault();shortcut(kind);return}
      }
    }
    if(e.ctrlKey||e.metaKey) {
      const kind=({b:'bold',i:'italic',u:'underline',k:'link'} as const)[e.key.toLowerCase() as 'b']
      if(kind) {e.preventDefault();hotkey(kind)}
    }
  }
  // Some mobile keyboards send beforeinput without a corresponding keydown.
  // Register once, dispatching to the latest committed block and selection.
  const before=useEffectEvent((e:InputEvent)=>{
    if(e.isComposing||composing.current||!e.cancelable)return
    const enterKey=e.inputType==='insertParagraph'||e.inputType==='insertLineBreak'
    if(!enterKey&&e.inputType!=='deleteContentBackward'&&e.inputType!=='deleteContentForward')return
    const r=cursor(box.current!)
    if(!r)return
    if(enterKey) {
      e.preventDefault()
      enter(r,e.inputType==='insertLineBreak')
    } else if(onBoundary(e.inputType==='deleteContentBackward'?'Backspace':'Delete',r))e.preventDefault()
  })
  useLayoutEffect(()=>{
    const el=box.current!
    el.addEventListener('beforeinput',before)
    return ()=>el.removeEventListener('beforeinput',before)
  },[])
  const numbers=useRef<HTMLDivElement>(null)
  const list=b.kind==='list'||b.kind==='ordered'
  // Keep bullets outside the editable text. Measure each line's first glyph
  // so a long item can wrap without detaching its neighbours' markers.
  useLayoutEffect(()=>{
    const gutter=numbers.current,el=box.current
    if(!list||!gutter||!el)return
    let visible=false
    function paint(){
      if(!visible||!el||!gutter)return
      const top=el.getBoundingClientRect().top
      const nodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
      const marks:{y:number;text:string}[]=[]
      const range=document.createRange()
      let start=true
      for(let node=nodes.nextNode();node;node=nodes.nextNode()) {
        const text=node.textContent||''
        let from=0
        while(from<text.length){
          if(start) {
            range.setStart(node,from)
            range.setEnd(node,from+1)
            const r=range.getBoundingClientRect()
            marks.push({y:r.top-top+r.height/2,text:b.kind==='list'?'•':String(marks.length+1)+'.'})
          }
          const next=text.indexOf('\n',from)
          if(next<0){start=false;break}
          from=next+1
          start=true
        }
      }
      gutter.style.top=el.offsetTop+'px'
      gutter.replaceChildren(...marks.map(({y,text})=>{
        const span=document.createElement('span')
        span.style.top=y+'px'
        span.textContent=text
        return span
      }))
    }
    const resize=new ResizeObserver(paint)
    const visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;paint()})
    resize.observe(el)
    visibility.observe(el)
    return ()=>{resize.disconnect();visibility.disconnect()}
  },[b,list])
  return <>
    {list&&<div className="wr-markers" ref={numbers} aria-hidden="true"/>}
    <div ref={box} lang={locale} aria-label={label} role="textbox" aria-multiline contentEditable="plaintext-only"
    suppressContentEditableWarning className="ab-field" style={blockStyle(b)} data-placeholder={placeholder}
    spellCheck onKeyDown={key} onMouseUp={report} onKeyUp={report} onFocus={report}
    onInput={input} onPaste={e=>{
      e.preventDefault()
      const value=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n')
      const r=cursor(box.current!)
      if(paste&&r&&value.trim().includes('\n')&&b.kind!=='list'&&b.kind!=='ordered')paste(r,value)
      else if(value)insert(value)
    }}
    onDrop={e=>e.preventDefault()}
    onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false;input()}}/>
  </>
}
