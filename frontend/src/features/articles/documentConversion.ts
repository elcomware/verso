import { articleURL, bookLimit, makeBlock, type Block } from './articleText'
import { word, wordPackage, wordPhoto } from './wordPackage'
import type { RichRun } from '../typography/richStyle'

const relationships='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const elements=(node:Element|Document,name:string)=>Array.from(node.getElementsByTagNameNS(word,name))
const attr=(node?:Element,key='val')=>node?.getAttributeNS(word,key)??''
const val=(node:Element,name:string)=>attr(node.getElementsByTagNameNS(word,name)[0])
const on=(node:Element,name:string)=>{
  const flag=node.getElementsByTagNameNS(word,name)[0]
  return flag && !['0','off','false','none'].includes(attr(flag))
}

export type Conversion={title:string;blocks:Block[];notes:string[]}

function lists(numbering?:Document) {
  const formats=new Map<string,string>()
  const ids=new Map<string,string>()
  if(numbering){
    for(const n of elements(numbering,'abstractNum')){
      for(const level of elements(n,'lvl'))formats.set(attr(n,'abstractNumId')+'/'+attr(level,'ilvl'),val(level,'numFmt'))
    }
    for(const n of elements(numbering,'num'))ids.set(attr(n,'numId'),val(n,'abstractNumId'))
  }
  return (p:Element)=>formats.get(ids.get(val(p,'numId'))+'/'+(val(p,'ilvl')||'0'))
}

function paragraph(p:Element,links:Map<string,string>,omitted:()=>void) {
  const runs:RichRun[]=[]
  let text=''
  for(const run of elements(p,'r')){
    const from=text.length
    for(const part of run.children){
      if(part.namespaceURI!==word)continue
      if(part.localName==='t')text+=part.textContent
      if(part.localName==='tab')text+='\t'
      if(part.localName==='br' || part.localName==='cr')text+='\n'
    }
    if(from===text.length)continue
    const span:RichRun={from,to:text.length}
    if(on(run,'b'))span.bold=true
    if(on(run,'i'))span.italic=true
    if(on(run,'u'))span.underline=true
    if(on(run,'strike'))span.strike=true
    if(run.parentElement?.localName==='hyperlink'){
      const link=links.get(run.parentElement.getAttributeNS(relationships,'id')||'')
      if(link && articleURL(link))span.href=link
      else omitted()
    }
    if(Object.keys(span).length>2)runs.push(span)
  }
  return {text,...(runs.length?{runs}:{})}
}

export async function convertDocument(file:File, fr:boolean, signal:AbortSignal):Promise<Conversion>{
  const t=(en:string,french:string)=>fr?french:en
  let title=file.name.replace(/\.[^.]+$/,'').replace(/\p{Cc}/gu,' ').trim()
  const blocks:Block[]=[]
  const notes=new Set<string>()
  if(!title||Array.from(title).length>300)throw Error()
  if(/\.txt$/i.test(file.name)){
    if(file.size>2<<20)throw Error()
    const body=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(body))throw Error()
    for(const text of body.replace(/\r\n?/g,'\n').split(/\n\s*\n/,bookLimit+1)){
      if(text.trim())blocks.push({...makeBlock('paragraph'),text})
      else if(blocks.length>=bookLimit)throw Error()
    }
    if(!blocks.length || blocks.length>bookLimit)throw Error()
    return {title,blocks,notes:[]}
  }
  if(!/\.docx$/i.test(file.name))throw Error()
  const {doc,media,links,numbering,extra}=await wordPackage(file)
  const format=lists(numbering)
  // Reject nested structures that would otherwise duplicate text or table data.
  if (doc.querySelector('tbl tbl, p p')) throw Error()
  const body=elements(doc,'body')[0]
  const omitted=()=>notes.add(t('Some links were converted to text.','Certains liens ont été convertis en texte.'))
  const layout=()=>notes.add(t('Check the layout, lists and table formatting.','Vérifiez la mise en page, les listes et les tableaux.'))
  const skip=()=>notes.add(t('Headers, notes and unsupported objects are omitted.','Les en-têtes, notes et objets non pris en charge sont ignorés.'))
  if(extra || ['pict','object','altChunk','sdt','del','fldChar','txbxContent'].some(k=>elements(body,k).length))skip()
  let photoBytes=0, count=0, list='', hasTitle=false
  const photos=new Map<string,string>()
  for(const row of body.children){
    signal.throwIfAborted()
    if(blocks.length>bookLimit)throw Error()
    if(row.localName==='sectPr')continue
    if(row.localName==='tbl'){
      list=''
      const cells=elements(row,'tr').map(tr=>elements(tr,'tc').map(tc=>
        elements(tc,'p').map(p=>paragraph(p,links,omitted).text).join('\n')))
      if(cells.some(line=>line.some(cell=>cell.trim())))blocks.push({...makeBlock('table'),cells})
      layout()
      if(elements(row,'drawing').length)skip()
      continue
    }
    if(row.localName!=='p' || row.namespaceURI!==word){skip();continue}
    const style=val(row,'pStyle').toLowerCase().replace(/\s/g,'')
    const content=paragraph(row,links,omitted)
    const styledList=/^list(bullet|number)\d*$/.test(style)
    const number=val(row,'numId') || (styledList ? style : '')
    const bullet=format(row)==='bullet'||style.startsWith('listbullet')
    if(content.text.trim()){
      if(!hasTitle && !blocks.length && ['title','titre'].includes(style)){
        title=content.text.replace(/\s+/g,' ').trim()
        hasTitle=true
      }else{
        const kind:Block['kind']=number && number!=='0' ? (bullet?'list':'ordered')
          : /^(heading|titre)1$/.test(style) ? 'h2'
          : /^(heading|titre)\d/.test(style) ? 'h3'
          : /quote|citation/.test(style) ? 'quote' : 'paragraph'
        const block={...makeBlock(kind),...content}
        const align=val(row,'jc')
        if(align==='center'||align==='right'||align==='left')block.align=align
        if(align==='both')block.align='justify'
        const previous=blocks.at(-1)
        if(number && !styledList && number!=='0' && (val(row,'ilvl')>'0'|| !['bullet','decimal'].includes(format(row)||'')))layout()
        if(number && number!=='0' && list===number && previous?.kind===kind && previous.text.length+block.text.length<16000){
          const start=previous.text.length+1
          previous.text+='\n'+block.text
          if(block.runs)previous.runs=[...previous.runs??[],...block.runs.map(s=>({...s,from:s.from+start,to:s.to+start}))]
        }else blocks.push(block)
        list=number
      }
    }
    for(const drawing of elements(row,'drawing')){
      signal.throwIfAborted()
      const id=drawing.getElementsByTagNameNS('*','blip')[0]?.getAttributeNS(relationships,'embed')||''
      const bytes=media.get(id)
      if(!bytes || ++count>24){skip();continue}
      try{
        const src=photos.get(id)??await wordPhoto(bytes)
        photos.set(id,src)
        if((photoBytes+=src.length)>3600000)throw Error()
        const alt=drawing.getElementsByTagNameNS('*','docPr')[0]?.getAttribute('descr')?.trim()
        if(!alt)notes.add(t('Replace the suggested image descriptions.','Remplacez les descriptions d’images proposées.'))
        blocks.push({...makeBlock('image'),src,alt:alt||t('Image ','Illustration ')+count})
      }catch{
        notes.add(t('Some images could not be imported.','Certaines images n’ont pas pu être importées.'))
      }
    }
  }
  if(!blocks.length || blocks.length>bookLimit || !title || Array.from(title).length>300)throw Error()
  return {title,blocks,notes:[...notes]}
}
