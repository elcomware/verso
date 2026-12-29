import { newArticle, type Article } from '../articles/articlePlan'
import { makeBlock, type Block } from '../articles/articleText'
import { bookCoverSVG,makeBookCover } from '../articles/bookCover'
import { defaultLayout } from '../articles/bookDesign'
import type { Brand } from '../brand/brand'
import { legibleTint,over } from '../brand/templatePalette'
import { catalogue, materialise } from '../creative/catalogue'
import { ideaPalette,topics,type Brief } from '../creative/ideaTopics'
import { blankPage } from '../projects/model'
import { paint } from '../rendering/render'

export type Edition={article:Article;cover:string;palette:Brand;slot:number}
// The writing editor accepts JPEG image blocks and editable book panels.
// Resolve the same free vector as the carousel and keep it separate from copy.
export async function writingIdea(req:Brief,edition:number,slot:number,brand?:Brand|null):Promise<Edition>{
  const topic=topics[req.topic],i=Number(req.locale==='fr'),book=req.kind==='book'
  const palette=ideaPalette(req,slot,edition,brand)
  const {paper,ink,accent}=palette
  const bg=slot%2?ink:paper
  const symbol=edition%2?topic.steps[slot%3].symbol:topic.artwork
  const vector=catalogue.find(e=>e.key==='vector/'+symbol)
  if(vector?.kind!=='vector'||vector.pack)throw Error('Missing illustration')
  const p=blankPage(palette)
  p.fill=bg
  const height=vector.asset.height/vector.asset.width*16/9,w=Math.min(.9,.88/height),h=w*height
  const [layer]=materialise(vector,'landscape',p,!!i,undefined,legibleTint(accent,bg,palette,3))
  p.layers=[{...layer,x:(1-w)/2,y:(1-h)/2,w,h}]
  const canvas=document.createElement('canvas')
  await paint(canvas,p,'landscape',req.locale,.65)
  const src=canvas.toDataURL('image/jpeg',.91)
  canvas.width=canvas.height=0

  const article=newArticle(Intl.DateTimeFormat().resolvedOptions().timeZone,req.locale,book?'book':'article')
  article.title=topic.title[i];article.excerpt=topic.intro[i]
  const tone=legibleTint(accent,'#ffffff',palette)
  const font=slot%2?'sans':'serif'
  const intro:Block={...makeBlock(slot===2?'quote':'paragraph'),text:article.excerpt,size:22,font}
  const image:Block={...makeBlock('image'),src,alt:vector.name[i],featured:true,placement:slot===0?'left':slot===3?'right':'wide'}
  article.blocks=book?[intro]:slot===1?[image,intro]:[intro,image]
  for(const [j,step] of topic.steps.entries()){
    const title=step.label[i]
    if(book&&j)article.blocks.push(makeBlock('pagebreak'))
    article.blocks.push({...makeBlock('h2'),font,text:title,rich:true,runs:[{from:0,to:title.length,ink:tone,bold:true}]},
      {...makeBlock('paragraph'),text:step.note[i],font,leading:148,size:19})
  }
  if(!book)return {article,cover:src,palette,slot}
  const cover=makeBookCover((['folio','atlas','orbit','bloom'] as const)[slot])
  const top=slot>1
  cover.graphic='none'
  cover.front=bg;cover.ink=over(bg,palette);cover.accent=legibleTint(accent,bg,palette,3)
  cover.back=ink;cover.backInk=over(ink,palette);cover.spine=accent;cover.spineInk=over(accent,palette)
  cover.title=article.title;cover.blurb=article.excerpt;cover.subtitle=topic.label[i]
  cover.positions={title:{x:10,y:top?46:10,w:80,h:26},subtitle:{x:10,y:top?74:38,w:80,h:8}}
  cover.elements=[{panel:'front',kind:'photo',x:10,y:top?10:49,w:80,h:32,ink:cover.ink,size:20,src,text:vector.name[i]}]
  article.layout={...defaultLayout,cover,author:brand?.name??'',style:slot%2?'modern':'classic',
    columns:slot%2?2:1,paper:slot===0?'A5':slot===3?'Letter':'A4',accent:tone}
  const svg=bookCoverSVG(cover,article.title,article.layout.author,article.layout.paper,'front')
  return {article,cover:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),palette,slot}
}
