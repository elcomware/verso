import { blankPage, createProject, type Project } from '../projects/model.ts'
import { defaults } from '../animation/timing.ts'
import type { Article } from './articlePlan.ts'

// This is an editable, independent trailer. Never copy CMS destinations,
// reminders, approval records, inline URLs or a remote media reference.
function short(raw:string, limit:number) {
  const chars=Array.from(raw.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\s+/g,' ').trim())
  return chars.length<=limit ? chars.join('') : chars.slice(0,limit-1).join('').trimEnd()+'…'
}
export function motionFromArticle(source:Article):Project {
  const locale = source.locale || 'en'
  const book=source.kind==='book'
  const label=book?(locale==='fr'?'Livre':'Book'):'Article'
  const chapters=[{title:source.title.trim()||label,body:source.excerpt.trim(),image:''}]
  for(const b of source.blocks) {
    const current=chapters[chapters.length-1]
    if(b.kind==='image' && b.src?.startsWith('data:image/') && !current.image) current.image=b.src
    if(!b.text.trim())continue
    if((b.kind==='h2'||b.kind==='h3')&&chapters.length<8) {
      chapters.push({title:b.text,body:'',image:''})
    } else if(['quote','callout','paragraph','list','ordered'].includes(b.kind)) {
      if(!current.body)current.body=b.text
      else if(chapters.length===1)chapters.push({title:b.text,body:'',image:''})
    }
  }
  // Keep one scene for a short note, and a maximum of eight for long books.
  const pages=chapters.map(({title,body,image},index)=>{
    const p=blankPage()
    p.duration=5
    p.timing={...defaults,effect:'Rise',keys:[]}
    const dark=index%2===0
    p.fill=dark?'#153539':'#F6EEDC'
    p.light=!dark
    const ink=dark?'#FEF4DB':'#19393A'
    const accent=dark?'#FFAE77':'#AA492E'
    const headline=short(title,58)
    p[locale]={...p[locale],label:label.toUpperCase(),title:headline,body:short(body,115),
      footer:String(index+1).padStart(2,'0')+'  /  '+String(chapters.length).padStart(2,'0')}
    p.layers=[
      {id:'rule',kind:'box',x:.08,y:.074,w:.09,h:.005,ink:accent},
      {id:'section',kind:'text',field:'label',x:.08,y:.095,w:.72,size:35,bold:true,tracking:3,ink:accent},
      {id:'folio',kind:'text',field:'footer',x:.73,y:.095,w:.2,size:29,ink,align:'right'},
      {id:'title',kind:'text',field:'title',x:.08,y:image?.47:.27,w:.84,size:headline.length>35?76:94,bold:true,ink},
      {id:'description',kind:'text',field:'body',x:.08,y:image?.73:.59,w:.84,size:43,leading:1.32,ink},
    ]
    if(image) p.layers.unshift({id:'photo',kind:'image',x:.08,y:.17,w:.84,h:.255,photo:image,photoFit:'fill'})
    return p
  })
  return {...createProject(),videoProject:true,format:'story',locale,pages,
    name:short(chapters[0].title,55)+(locale==='fr'?' · Vidéo':' · Video')}
}
