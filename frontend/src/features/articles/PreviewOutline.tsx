import { useMemo, useState } from 'react'
import { DocumentOutline } from './DocumentOutline'
import { bookStructure } from './bookDesign'
import { sheetsOf, type Sheet } from './documentPages'
import type { Block } from './articleText'
import type { Article } from './articlePlan'

// A read-only projection for previews and individual cover faces. The rows
// are display labels owned by the view, never inserted into the manuscript.
export type OutlineItem={name:string;kind?:Block['kind'];selected?:boolean;choose:()=>void}
export type OutlinePage={name:string;items:OutlineItem[];choose:()=>void;selected?:boolean}
const noop=()=>{}
export function PreviewOutline({pages,fr,label}:{pages:OutlinePage[];fr:boolean;label:string}){
  const blocks:Block[]=[],items:OutlineItem[]=[]
  let active=0
  const sheets:Sheet[]=pages.map((page,i)=>{
    if(page.selected)active=blocks.length
    return page.items.map((item,k)=>{
      const index=blocks.length
      if(item.selected)active=index
      const block:Block={id:i+'-'+k,kind:item.kind||'paragraph',text:item.name,print:k?undefined:{pageTitle:page.name}}
      blocks.push(block)
      items.push(item)
      return {block,index}
    })
  })
  return <DocumentOutline readOnly pagesLabel={label} blocks={blocks} structure={[]} sheets={sheets}
    active={active} fr={fr} limit={blocks.length} update={noop} move={noop}
    jump={(index,page)=>page?pages[sheets.findIndex(sheet=>sheet[0].index===index)]?.choose():items[index]?.choose()}/>
}

export function ReadingOutline({article:a,fr,jump}:{article:Article;fr:boolean;jump:(n:number,anchor?:string)=>void}){
  const [target,select]=useState(0)
  const book=a.kind==='book'
  const structure=useMemo(()=>book?bookStructure(a.blocks,a.locale==='fr',a.layout):[],[a.blocks,a.locale,a.layout,book])
  const sheets=useMemo(()=>sheetsOf(a.blocks,structure),[a.blocks,structure])
  return <DocumentOutline readOnly blocks={a.blocks} structure={structure} sheets={sheets} book={book}
    active={target} fr={fr} limit={a.blocks.length} update={noop} move={noop}
    jump={n=>{
      const index=Math.min(n,a.blocks.length-1)
      if(index<0)return
      select(index)
      jump(index,structure[index]?.anchor)
    }}/>
}
