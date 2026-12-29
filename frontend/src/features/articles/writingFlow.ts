import { makeBlock, textKinds, type Block } from './articleText.ts'
import { pinLabels } from './documentPages.ts'
import type { RichRun } from '../typography/richStyle.ts'

type Range = {from:number; to:number}
export type FlowEdit = {start:number; count:number; insert:Block[]; index:number; offset:number}

const bound = (runs:RichRun[],from:number,to:number) => runs.filter(r=>r.to>from&&r.from<to).map(r=>({
  ...r,from:Math.max(from,r.from)-from,to:Math.min(to,r.to)-from,
}))
const fits = (b:Block) => (b.runs?.length||0)<=1000 && (b.text.length<=16000 || Array.from(b.text).length<=16000)
const restyle = (b:Block,offset:number) => bound(b.runs||[],offset,b.text.length)
const offsetRuns = (runs:RichRun[],start:number) => runs.map(r=>({...r,from:r.from+start,to:r.to+start}))
// Keep paragraph metrics, not the previous heading, section marker or bookmark.
function paragraph(b:Block):Block {
  const {font,size,leading,align,rich}=b
  return {...makeBlock('paragraph'),rich,...(b.groups&&{groups:b.groups}),...(b.kind==='paragraph'&&{font,size,leading,align})}
}
export function splitText(blocks:Block[],index:number,r:Range,page=false):FlowEdit {
  const b=blocks[index]
  const left={...b,text:b.text.slice(0,r.from),runs:bound(b.runs||[],0,r.from)}
  const right={...paragraph(b),...(page&&{groups:undefined}),text:b.text.slice(r.to),runs:restyle(b,r.to)}
  const insert:Block[]=[left]
  if(page&&r.from===0&&r.to===0)
    return {start:index,count:1,insert:[makeBlock('pagebreak'),b],index:index+1,offset:0}
  if(page)insert.push(makeBlock('pagebreak'))
  const next=blocks[index+1]
  // Starter books already provide the first paragraph beneath a chapter heading.
  if(!page && (b.kind==='h2'||b.kind==='h3') && !right.text && next?.kind==='paragraph' && !next.text)
    return {start:index,count:1,insert,index:index+1,offset:0}
  if(!page&&r.from===0&&r.to===0&&b.text.length) {
    return {start:index,count:1,insert:pinLabels([b],[paragraph(b),b]),index:index+1,offset:0}
  }
  if(!page&&(b.kind==='list'||b.kind==='ordered')) {
    if(!b.text)return {start:index,count:1,insert:[{...b,kind:'paragraph'}],index,offset:0}
    left.text=left.text.replace(/\n$/,'')
    left.runs=bound(left.runs,0,left.text.length)
  }
  insert.push(right)
  return {start:index,count:1,insert,index:index+insert.length-1,offset:0}
}

export function joinText(blocks:Block[],leftIndex:number):FlowEdit|undefined {
  const left=blocks[leftIndex],right=blocks[leftIndex+1]
  if(!left||!right)return
  if(left.kind==='pagebreak' || right.kind==='pagebreak') {
    const start=left.kind==='pagebreak'?leftIndex:leftIndex+1
    return {start,count:1,insert:[],index:leftIndex,offset:left.text.length}
  }
  if(!textKinds.includes(left.kind)||!textKinds.includes(right.kind))return
  if((left.groups?.at(-1)?.id)!==(right.groups?.at(-1)?.id))return
  if(!left.text) {
    if(left.print?.part || left.print?.pageTitle || left.print?.division || left.print?.bookmark || left.print?.role)return
    return {start:leftIndex,count:1,insert:[],index:leftIndex,offset:0}
  }
  // Never silently discard a chapter boundary or a cross-reference.
  if(right.print?.part || right.print?.pageTitle || right.print?.division || right.print?.bookmark || right.print?.role)return
  const joined={...left,text:left.text+right.text,rich:left.rich||right.rich,
    runs:[...(left.runs||[]),...offsetRuns(right.runs||[],left.text.length)]}
  if(!fits(joined))return
  return {start:leftIndex,count:2,insert:[joined],index:leftIndex,offset:left.text.length}
}

function parseLines(value:string, styleFirst:boolean) {
  const result:{kind:Block['kind'];text:string}[]=[]
  let sequence=0
  for(const line of value.split('\n')) {
    if(!line.trim()){sequence=0;continue}
    const m=!styleFirst&&!result.length?null:/^(#{1,3}|>|[-*•]|\d+\.)[ \t]+(.+)$/.exec(line)
    const symbol=m?.[1]||''
    const number=Number.parseInt(symbol,10)
    const kind:Block['kind']=symbol.startsWith('#')?(symbol.length===3?'h3':'h2'):
      symbol==='>'?'quote':['-','*','•'].includes(symbol)?'list':
      (sequence>0&&number===sequence+1)||number===1?'ordered':'paragraph'
    const text=kind==='paragraph'?line:m![2]
    const last=result[result.length-1]
    if(last?.kind===kind&&((kind==='list'&&sequence===-1)||(kind==='ordered'&&sequence>0&&number===sequence+1)))
      last.text+='\n'+text
    else result.push({kind,text})
    sequence=kind==='ordered'?number:kind==='list'?-1:0
  }
  return result
}

// Paste is one history operation. Existing marks before and after a replaced
// selection still point to the correct UTF-16 offsets, including astral text.
export function pasteText(b:Block,index:number,r:Range,value:string,room:number):FlowEdit|undefined {
  const lines=parseLines(value,b.kind==='paragraph'&&r.from===0&&r.to===b.text.length)
  if(!lines.length||lines.length>room)return
  const before=b.text.slice(0,r.from),after=b.text.slice(r.to)
  const insert=lines.map(({kind,text},i):Block=>{
    if(i===0) {
      const convert=!before&&!after&&b.kind==='paragraph'&&kind!=='paragraph'
      return {...b,kind:convert?kind:b.kind,text:before+text,runs:bound(b.runs||[],0,r.from)}
    }
    return {...(kind==='paragraph'?paragraph(b):makeBlock(kind)),...(b.groups&&{groups:b.groups}),text}
  })
  const last=insert[insert.length-1], offset=last.text.length
  if(after) {
    last.text+=after
    last.rich=b.rich
    last.runs=[...(last.runs||[]),...offsetRuns(restyle(b,r.to),offset)]
  }
  if(!insert.every(fits))return
  return {start:index,count:1,insert,index:index+insert.length-1,offset}
}
