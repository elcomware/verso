import { unzipSync } from 'fflate'
import { rasterFormat } from '../media/raster'
import { localPhoto } from './ArticleElements'

export const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const xml = (bytes:Uint8Array) => {
  const value = new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if (/<!DOCTYPE|<!ENTITY/i.test(value) || value.split('<',180001).length>180000) throw Error()
  const doc = new DOMParser().parseFromString(value,'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw Error()
  return doc
}

// Check archive sizes before inflating any data. Ignore embedded objects.
export async function wordPackage(file:File) {
  if (file.size>16<<20 || file.size<22) throw Error()
  const input = new Uint8Array(await file.arrayBuffer())
  const view = new DataView(input.buffer)
  const end = input.length-22
  if (view.getUint32(end,true)!==0x06054b50 || view.getUint32(end+4,true)!==0 ||
    view.getUint16(end+8,true)!==view.getUint16(end+10,true)) throw Error()
  let cursor = view.getUint32(end+16,true)
  if (cursor+view.getUint32(end+12,true)!==end) throw Error()
  let budget = 40<<20
  const names = new Set<string>()
  const select = new Map<string,number>()
  unzipSync(input,{filter:e=>{
    const name=e.name
    if (names.size>=1024 || !name || name.length>256 || /(^\/|\\|:|[\0-\x1f]|(?:^|\/)\.{1,2}(?:\/|$)|vbaProject|activeX)/i.test(name)
      || names.has(name.toLowerCase()) || (budget-=e.originalSize)<0
      || view.getUint32(cursor,true)!==0x02014b50 || (view.getUint16(cursor+8,true)&1)) throw Error()
    names.add(name.toLowerCase())
    const local = view.getUint32(cursor+42,true)
    if (view.getUint32(local,true)!==0x04034b50 || (view.getUint16(local+6,true)&1)
      || local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true)+e.size>view.getUint32(end+16,true)) throw Error()
    cursor+=46+view.getUint16(cursor+28,true)+view.getUint16(cursor+30,true)+view.getUint16(cursor+32,true)
    if (['[Content_Types].xml','word/document.xml','word/numbering.xml','word/_rels/document.xml.rels'].includes(name)) {
      if (e.originalSize>6<<20) throw Error()
      select.set(name,e.originalSize)
    } else if (/^word\/media\/[^/]+\.(png|jpe?g)$/i.test(name)) select.set(name,e.originalSize)
    return false
  }})
  if(cursor!==end || names.size!==view.getUint16(end+10,true))throw Error()
  const parts = unzipSync(input,{filter:e=>select.has(e.name)})
  for(const [name,size] of select)if(parts[name]?.length!==size)throw Error()
  const types = xml(parts['[Content_Types].xml'])
  if (!Array.from(types.getElementsByTagNameNS('*','Override')).some(e=>
    e.getAttribute('PartName')==='/word/document.xml' &&
    e.getAttribute('ContentType')==='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml')) throw Error()
  const doc=xml(parts['word/document.xml'])
  if(doc.documentElement.namespaceURI!==word || doc.documentElement.localName!=='document') throw Error()
  const rels=parts['word/_rels/document.xml.rels']
  const media=new Map<string,Uint8Array>()
  const links=new Map<string,string>()
  if(rels)for(const rel of xml(rels).getElementsByTagNameNS('*','Relationship')){
    const id=rel.getAttribute('Id'),target=rel.getAttribute('Target')
    if(!id || !target)continue
    if(rel.getAttribute('Type')?.endsWith('/hyperlink'))links.set(id,target)
    if(rel.getAttribute('TargetMode')==='External' || !rel.getAttribute('Type')?.endsWith('/image'))continue
    const path=target.startsWith('/')?target.slice(1):'word/'+target
    if(/^word\/media\/[^/]+$/.test(path) && parts[path])media.set(id,parts[path])
  }
  const numbering=parts['word/numbering.xml']
  return {doc,media,links,numbering:numbering?xml(numbering):undefined,
    extra:Array.from(names).some(s=>/^word\/(header|footer|footnotes|endnotes|comments)/.test(s))}
}

// Limit bitmap allocation before passing an image to the browser.
export function wordPhoto(bytes:Uint8Array) {
  const type=rasterFormat(String.fromCharCode(...bytes.slice(0,12)))
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let w=0,h=0
  if(type==='PNG' && view.getUint32(12)===0x49484452){
    w=view.getUint32(16)
    h=view.getUint32(20)
  }else if(type==='JPEG'){
    for(let i=2;i<bytes.length-9 && bytes[i]===255;){
      const marker=bytes[i+1], size=view.getUint16(i+2)
      if(size<2)break
      if([192,193,194].includes(marker)){
        h=view.getUint16(i+5)
        w=view.getUint16(i+7)
        break
      }
      i+=size+2
    }
  }
  if(!w || !h || w>8192 || h>8192 || w*h>16000000)throw Error()
  return localPhoto(new File([new Uint8Array(bytes)],'photo',{type:type==='PNG'?'image/png':'image/jpeg'}))
}
