import { id } from '../projects/model.ts'
import { makeBlock, type Block, type BlockGroup } from './articleText.ts'
import { folio, type bookStructure, type PrintBlock } from './bookDesign.ts'

export type Matter = NonNullable<PrintBlock['part']>
export const matters: Matter[] = ['front','body','back']
export type Sheet = {block:Block; index:number}[]
type Metadata = Pick<PrintBlock,'division'|'matterGroup'|'pageTitle'|'part'>
type Structure = ReturnType<typeof bookStructure>
export type SheetInfo = {
  key:string; folio:string; body:Sheet; end?:Block; part:Matter; division:string; title:string
  heading?:Sheet[number]; subheading?:Sheet[number]
}
export type PageAction =
  | {kind:'add'; heading?:'h2'|'h3'; title?:string}
  | {kind:'position'; to:number; part:Matter; division:string; matterGroup?:string; title:string; wholePart?:boolean}
  | {kind:'remove'}
  | {kind:'clear'}
  | {kind:'demote'; id:string}
export type Update = {blocks:Block[]; index:number}

// Editorial pages are separated explicitly or by a change of matter.
// The trailing break remains editable on the paper but isn't a layer.
export function sheetsOf(blocks:Block[],structure:Structure):Sheet[] {
  const sheets:Sheet[]=[[]]
  blocks.forEach((block,index)=>{
    if((structure[index]?.starts||(index>0&&structure[index]?.sheet!==structure[index-1]?.sheet&&blocks[index-1].kind!=='pagebreak'))&&sheets.at(-1)?.length)sheets.push([])
    sheets[sheets.length-1].push({block,index})
    if(block.kind==='pagebreak')sheets.push([])
  })
  return sheets
}

export function pageInfo(sheets:Sheet[],structure:Structure):SheetInfo[] {
  let part:Matter='body',division='',heading:Sheet[number]|undefined,subheading:Sheet[number]|undefined
  const totals={front:0,body:0,back:0}
  return sheets.map((sheet,n)=>{
    const end=sheet.at(-1)?.block.kind==='pagebreak'?sheet.at(-1)!.block:undefined
    const body=end?sheet.slice(0,-1):sheet
    const first=sheet[0]?.block
    const next=structure[sheet[0]?.index]?.part||part
    const name=(next==='body'?first?.print?.division:first?.print?.matterGroup)||''
    if(next!==part||name!==division)heading=subheading=undefined
    part=next
    division=name
    const chapter=body.find(v=>v.block.kind==='h2')
    if(part==='body'&&chapter){heading=chapter;subheading=undefined}
    const section=body.find(v=>v.block.kind==='h3'&&(!chapter||v.index>chapter.index))
    if(part==='body'&&section)subheading=section
    const title=first?.print?.pageTitle||chapter?.block.text||section?.block.text||
      body.find(v=>v.block.text||v.block.alt)?.block
    const number=folio(part,totals[part]++,totals.body)
    const page={folio:number,key:first?.id||'empty-'+n,body,end,part,division,heading,subheading,
      title:(typeof title==='string'?title:title?.text||title?.alt||'').trim().slice(0,120)}
    // Later headings on a sheet are visible in its layers. The last one
    // is the context for a continuation page without its own heading.
    if(part==='body')for(const entry of body){
      if(entry.block.kind==='h2'){heading=entry;subheading=undefined}
      if(entry.block.kind==='h3')subheading=entry
    }
    return page
  })
}

export function partRange(pages:SheetInfo[],current:number){
  const page=pages[current]
  let start=current,end=current
  const matches=(p:SheetInfo)=>p?.part===page.part&&p.division===page.division
  if(page.division){
    while(matches(pages[start-1]))start--
    while(matches(pages[end+1]))end++
  }
  return {start,end}
}

// Assignments must keep matter in reading order. If an existing part is
// selected, put the page alongside that part instead of duplicating its name.
export function pagePositions(pages:SheetInfo[],current:number,part:Matter,division:string,book:boolean,wholePart=false){
  const {start,end}=book&&wholePart&&part===pages[current]?.part&&pages[current].division
    ?partRange(pages,current):{start:current,end:current}
  const others=pages.filter((_,i)=>i<start||i>end)
  if(!book)return {low:0,high:others.length,others}
  const rank=matters.indexOf(part)
  const low=others.filter(p=>matters.indexOf(p.part)<rank).length
  const high=others.filter(p=>matters.indexOf(p.part)<=rank).length
  if(division.trim()) {
    const match=others.findIndex((p,i)=>i>=low&&i<high&&p.part===part&&p.division===division.trim())
    if(match>=0) {
      const range=partRange(others,match)
      return {low:range.start,high:range.end+1,others}
    }
  }
  return {low,high,others}
}

export function pageLabels(b:Block):Metadata {
  return {part:b.print?.part,division:b.print?.division,matterGroup:b.print?.matterGroup,pageTitle:b.print?.pageTitle}
}
export function withLabels(b:Block,values:Metadata={}):Block {
  if(!b.print&&!values.division&&!values.matterGroup&&!values.part&&!values.pageTitle)return b
  const print={...b.print,part:values.part,division:values.division,matterGroup:values.matterGroup,pageTitle:values.pageTitle}
  return {...b,print:Object.values(print).some(v=>v!==undefined)?print:undefined}
}

// Keep labels on the page rather than on the text when the first layer moves.
export function pinLabels(before:Block[],after:Block[]):Block[] {
  const old=pageLabels(before[0])
  return after.map((b,i)=>withLabels(b,i===0?old:{}))
}

// One undo entry covers page reassignment, ordering and all boundary edits.
// Keep the existing break IDs wherever possible and don't manufacture breaks
// for boundaries already implied by front / main / back transitions.
export function arrange(pages:SheetInfo[],current:number,action:PageAction,book:boolean):Update|undefined {
  const page=pages[current]
  if(!page)return
  const rows=editablePages(pages)
  const row=rows[current]
  let target=current
  if(action.kind==='remove'){
    if(rows.length<2)return
    rows.splice(current,1)
    target=Math.min(current,rows.length-1)
  } else if(action.kind==='clear'){
    row.content=[makeBlock('paragraph')]
    row.title=undefined
    row.division=''
  } else if(action.kind==='demote'){
    // Removing a chapter/section boundary never destroys the author's text.
    const owner=rows.findIndex(r=>r.content.some(b=>b.id===action.id&&['h2','h3'].includes(b.kind)))
    if(owner<0)return
    rows[owner].content=rows[owner].content.map(b=>b.id===action.id?
      {...b,kind:'paragraph',print:b.print?{...b.print,role:undefined}:undefined}:b)
    target=owner
  } else if(action.kind==='add') {
    if(book&&action.heading&&row.part!=='body')return
    const content=[makeBlock('paragraph')]
    if(action.heading)content.unshift({...makeBlock(action.heading),text:action.title?.trim()||''})
    target=current+1
    rows.splice(target,0,{part:row.part,division:row.division,title:undefined,content,end:undefined})
  } else {
    const groupName=(action.part==='body'?action.division:action.matterGroup??'').trim()
    if(book&&action.wholePart&&page.division&&action.part===page.part) {
      const {start,end}=partRange(pages,current)
      const {low,high}=pagePositions(pages,current,action.part,groupName,true,true)
      const group=rows.splice(start,end-start+1)
      row.title=action.title.trim()||undefined
      for(const member of group)member.division=groupName
      const at=Math.max(low,Math.min(high,action.to))
      rows.splice(at,0,...group)
      return assemble(rows,at+current-start,book)
    }
    rows.splice(current,1)
    if(book) {
      row.title=action.title.trim()||undefined
      row.division=groupName
      row.part=action.part
    }
    const {low,high}=pagePositions(pages,current,action.part,groupName,book)
    target=Math.max(low,Math.min(high,action.to))
    rows.splice(target,0,row)
  }
  return assemble(rows,target,book)
}

function editablePages(pages:SheetInfo[]){
  return pages.map(p=>({part:p.part,division:p.division,title:p.body[0]?.block.print?.pageTitle,
    content:p.body.map(v=>v.block),end:p.end}))
}

function assemble(rows:ReturnType<typeof editablePages>, target:number,book:boolean) {
  const blocks:Block[]=[]
  let index=0
  rows.forEach((r,n)=>{
    if(n===target)index=blocks.length
    const body=r.content.length?r.content:[makeBlock('paragraph')]
    for(const [i,b] of body.entries()){
      if(!book){blocks.push(b);continue}
      const part=(n===0?r.part!=='body'||!!b.print?.part:rows[n-1].part!==r.part)?r.part:undefined
      blocks.push(withLabels(b,i===0?{part,pageTitle:r.title,division:r.part==='body'?r.division||undefined:undefined,matterGroup:r.part!=='body'?r.division||undefined:undefined}:{}))
    }
    if(n+1<rows.length&&(r.end||r.part===rows[n+1].part))blocks.push(r.end||makeBlock('pagebreak'))
  })
  return {blocks,index}
}

// Only reorder content. The page metadata and the separators stay with their
// original sheet, including when a drag crosses an implicit matter boundary.
export function moveLayer(pages:SheetInfo[],from:number,to:number,book:boolean):Update|undefined {
  if(from===to)return
  const owner=(n:number)=>pages.findIndex(p=>p.body.some(v=>v.index===n))
  const source=owner(from)
  let target=owner(to)
  if(source<0)return
  const atBreak=target<0
  if(atBreak){
    const boundary=pages.findIndex(p=>p.end&&p.body.at(-1)?.index===to-1)
    if(boundary<0)return
    target=boundary+(from<to?1:0)
  }
  if(target<0||target>=pages.length)return
  const rows=editablePages(pages)
  const start=from-pages[source].body[0].index
  const end=atBreak?(from<to?0:rows[target].content.length):to-pages[target].body[0].index
  const [block]=rows[source].content.splice(start,1)
  // Dragging a layer into another group places it with its new siblings.
  // Carrying the old path would split one folder into disjoint fragments.
  const groups=atBreak?undefined:pages[target].body[end].block.groups
  rows[target].content.splice(end,0,groups===block.groups?block:{...block,groups})
  const result=assemble(rows,target,book)
  result.index+=end
  return result
}

export function rangeAt(sheet:Sheet,index:number,depth:number){
  const at=sheet.findIndex(v=>v.index===index)
  const path=sheet[at]?.block.groups?.slice(0,depth+1)
  if(!path||path.length!==depth+1)return
  const inside=(i:number)=>path.every((g,j)=>sheet[i]?.block.groups?.[j]?.id===g.id)
  let lo=at,hi=at
  while(lo>0&&inside(lo-1))lo--
  while(hi+1<sheet.length&&inside(hi+1))hi++
  return {lo,hi}
}

// A selection crossing a folder boundary includes whole folders. Both the
// range preview and the model use the same bounds, local to the current page.
export function groupSpan(sheet:Sheet,start:number,end:number) {
  const from=sheet.findIndex(v=>v.index===start),to=sheet.findIndex(v=>v.index===end)
  if(from<0||to<from)return
  const rows=sheet.slice(from,to+1)
  const path=rows[0].block.groups||[]
  let depth=0
  while(depth<path.length&&rows.every(v=>v.block.groups?.[depth]?.id===path[depth].id))depth++
  const lo=rangeAt(sheet,start,depth)?.lo??from
  const hi=rangeAt(sheet,end,depth)?.hi??to
  const entries=sheet.slice(lo,hi+1)
  return {lo,hi,entries,depth,expanded:lo!==from||hi!==to,
    full:entries.some(v=>(v.block.groups?.length||0)>=4||v.block.kind==='pagebreak')}
}
export function groupLayers(blocks:Block[],sheet:Sheet,start:number,end:number,name:string):Update|undefined {
  const span=groupSpan(sheet,start,end)
  if(!span||span.full||!name.trim()||name.trim().length>60||/[\p{Cc}]/u.test(name))return
  const {entries,depth}=span
  const group:BlockGroup={id:id(),name:name.trim()}
  const next=blocks.slice()
  for(const {block:b,index} of entries){
    const groups=[...(b.groups||[])]
    groups.splice(depth,0,group)
    next[index]={...b,groups}
  }
  return {blocks:next,index:start}
}

export function editGroup(blocks:Block[],sheet:Sheet,index:number,depth:number,action:'up'|'down'|'remove'|'rename',name=''):Update|undefined {
  const at=rangeAt(sheet,index,depth)
  if(!at)return
  const {lo,hi}=at
  const next=blocks.slice()
  if(action==='remove'||action==='rename'){
    if(action==='rename'&&(!name.trim()||name.trim().length>60||/[\p{Cc}]/u.test(name)))return
    for(const {block:b,index:i} of sheet.slice(lo,hi+1)){
      const groups=[...b.groups!]
      if(action==='remove')groups.splice(depth,1)
      else groups[depth]={...groups[depth],name:name.trim()}
      next[i]={...b,groups:groups.length?groups:undefined}
    }
    return {blocks:next,index}
  }
  const other=action==='up'?lo-1:hi+1
  if(!sheet[other]||sheet[other].block.kind==='pagebreak')return
  const parent=depth>0?rangeAt(sheet,index,depth-1):undefined
  if(parent&&(other<parent.lo||other>parent.hi))return
  const peer=rangeAt(sheet,sheet[other].index,depth)
  const start=action==='up'?peer?.lo??other:lo
  const end=action==='up'?hi:peer?.hi??other
  const first=sheet[start].index
  const split=action==='up'?lo:hi+1
  const ordered=[...sheet.slice(split,end+1),...sheet.slice(start,split)].map(v=>v.block)
  next.splice(first,ordered.length,...(start===0?pinLabels(blocks.slice(first,first+ordered.length),ordered):ordered))
  return {blocks:next,index:next.findIndex(b=>b.id===blocks[index].id)}
}

// A chapter is a semantic heading followed by its actual continuation
// sheets. A heading in the middle of another chapter's sheet cannot be
// moved as a whole page without moving unrelated material.
export function chapterPageRange(pages:SheetInfo[],id:string) {
  const start=pages.findIndex(p=>p.heading?.block.id===id)
  if(start<0)return
  const first=pages[start]
  if(first.part!=='body'||first.body[0]?.block.id!==id)return
  let end=start
  while(pages[end+1]?.heading?.block.id===id&&pages[end+1].part==='body'&&pages[end+1].division===first.division)end++
  for(let i=start;i<=end;i++){
    const body=pages[i].body
    if(!body.length||body.filter(v=>v.block.kind==='h2').length!==(i===start?1:0))return
  }
  return {start,end}
}

// Move atomic, adjacent chapters within the same named Part (or unnamed
// main matter). Page-level break IDs belong to their physical boundaries;
// heading/text/media/group data and page titles travel with their sheets.
// No unrelated paragraphs, print matter or separator records are rebuilt.
export function moveChapter(blocks:Block[],pages:SheetInfo[],id:string,direction:-1|1):Update|undefined {
  const source=chapterPageRange(pages,id)
  if(!source)return
  const siblingPage=pages[direction<0?source.start-1:source.end+1]
  const siblingId=siblingPage?.heading?.block.id
  if(!siblingId||siblingId===id||siblingPage.division!==pages[source.start].division)return
  const sibling=chapterPageRange(pages,siblingId)
  if(!sibling||((direction<0?sibling.end+1:source.end+1)!==(direction<0?source.start:sibling.start)))return
  const low=Math.min(source.start,sibling.start),high=Math.max(source.end,sibling.end)
  const physical=pages.slice(low,high+1)
  // Inside this range every boundary is an authored page break because
  // matter does not change. Refuse an inconsistent input rather than lose a sheet.
  if(physical.slice(0,-1).some(p=>!p.end))return
  const reordered=direction<0?
    [...pages.slice(source.start,source.end+1),...pages.slice(sibling.start,sibling.end+1)]:
    [...pages.slice(sibling.start,sibling.end+1),...pages.slice(source.start,source.end+1)]
  const start=physical[0].body[0].index
  const last=physical.at(-1)!
  const length=last.body.at(-1)!.index-start+1+(last.end?1:0)
  const insert:Block[]=[]
  for(const [i,page] of reordered.entries()){
    const marker=physical[i].body[0].block.print?.part
    for(const [n,b] of page.body.entries()){
      const block=b.block
      // The explicit front/body/back boundary stays in its original slot.
      // Preserve all other print metadata on the original page/content.
      if(n===0&&block.print?.part!==marker){
        const print={...block.print}
        if(marker)print.part=marker
        else delete print.part
        const {print:_,...content}=block
        insert.push(Object.keys(print).length?{...content,print}:content)
      }else insert.push(block)
    }
    const separator=physical[i].end
    if(separator)insert.push(separator)
  }
  const next=[...blocks.slice(0,start),...insert,...blocks.slice(start+length)]
  return {blocks:next,index:next.findIndex(b=>b.id===id)}
}
