import { contrast, mix } from '../brand/brand'
import { makeBlock, type Block } from '../articles/articleText'
import type { Article } from '../articles/articlePlan'
import { addIllustration, jacketImage, packDocument } from '../packs/editorial'
import { alternateAlt, sections } from '../packs/sections'
import { photograph } from '../packs/photography'
import type { Recipe } from './recipe'
import { jacket } from './publications/jacket'

// Printed pages and article bodies use light stock, even if the jacket is dark.
function printInk(r:Recipe, pigment:string) {
  const base=contrast(r.paper,'#ffffff')>contrast(r.ink,'#ffffff')?r.paper:r.ink
  for(let i=0;i<=10;i++){
    const ink=mix(pigment,base,i/10)
    if(contrast(ink,'#ffffff')>=5.5)return ink
  }
  return '#172428'
}

function colour(b:Block, ink:string) {
  b.rich=true
  b.runs=[{from:0,to:b.text.length,ink,bold:true}]
}

function handbook(article:Article,r:Recipe) {
  const layout=article.layout
  if(!layout?.cover)throw Error('Missing guide artwork')
  const compact=r.layout===0
  const dual=r.layout===1 || r.layout===3
  const accent=printInk(r,r.accent), secondary=printInk(r,r.secondary)
  layout.paper=compact?'A5':r.layout===3?'Letter':'A4'
  layout.columns=dual?2:1
  layout.style=(['classic','modern','journal','modern'] as const)[r.layout]
  layout.accent=accent
  layout.cover=jacket(layout.cover,r)
  const heading=layout.style==='classic'?'serif':'sans'
  const body=layout.style==='modern'?'sans':'serif'
  let chapter=0, inChapter=false
  for(const b of article.blocks){
    if(b.kind==='pagebreak')continue
    if(b.kind==='h2'){
      inChapter=b.print?.part==='body'
      if(inChapter)chapter++
      b.font=heading
      b.size=compact?26:32+r.rhythm
      b.leading=117
      b.print={...b.print,accent:inChapter&&chapter%2===0?secondary:accent,columns:1}
    }else if(b.kind==='paragraph'){
      b.font=body
      b.size=compact?16:dual?18:20
      b.leading=compact?144:144+2*r.rhythm
      b.print={columns:dual&&inChapter?2:1}
    }else if(b.kind==='h3'){
      b.font=r.layout===3?'mono':heading
      b.size=compact?18:22
      b.leading=124
      b.print={columns:dual&&inChapter?2:1}
      colour(b,chapter%2===0?accent:secondary)
    }else if(b.kind==='callout'){
      b.size=compact?15:18
      b.print={...b.print,columns:1,mark:(['circle','square','diamond','bar','check'] as const)[(chapter+r.ornament)%5]}
    }else if(b.kind==='quote'){
      b.size=compact?20:25
      b.align=r.layout===2?'center':'left'
      b.print={columns:1}
      colour(b,secondary)
    }else if(b.kind==='ordered'||b.kind==='table'){
      b.size=compact?15:17
      b.print={columns:1}
    }
  }
}

async function feature(article:Article,r:Recipe) {
  const [lead,heading,example,pull,close]=article.blocks
  const {layout,pattern,ornament,rhythm,item,locale}=r
  const accent=printInk(r,r.accent)
  const alternate=printInk(r,r.secondary)
  const byline={...makeBlock('paragraph'),text:item.brand.toUpperCase(),size:15,leading:130,
    font:layout===3?'mono':'sans',align:layout===2?'center':'left'} satisfies Block
  colour(byline,alternate)
  for(const b of [lead,example,close]){
    b.font=layout%2?'sans':'serif'
    b.size=b===lead?22+rhythm%3:19
    b.leading=149+rhythm*3
  }
  heading.size=28+pattern
  heading.leading=121
  heading.font=layout===2?'serif':'sans'
  colour(heading,accent)
  pull.size=layout===2?31:24+ornament%4
  pull.align=layout===2?'center':'left'
  pull.font=layout===1?'sans':'serif'
  colour(pull,alternate)

  // Articles do not have print columns. A floated opening photograph is
  // editable in the article inspector and stacks on compact reading screens.
  if(layout===0){
    lead.rich=true
    lead.runs=[{from:0,to:[...lead.text][0].length,bold:true,ink:accent,scale:165+9*ornament}]
    article.blocks=[byline,lead,makeBlock('divider'),heading,example,pull,close]
  }else if(layout===2){
    heading.align='center'
    article.blocks=[byline,pull,lead,heading,example,close]
  }else{
    const section=sections[item.name]
    const second=layout===3
    const src=await photograph(item.name,second)
    const alt=(second?alternateAlt[section.image]:section.alt)[locale==='fr'?1:0]
    addIllustration(article,src,alt)
    const image=article.blocks[0]
    image.placement=second?(pattern%2?'left':'right'):'wide'
    article.blocks=second?[byline,image,lead,heading,example,pull,close]:
      [image,byline,lead,heading,example,pull,close]
    return src
  }
}

export async function publication(r:Recipe,book:boolean):Promise<{article:Article;cover?:string}> {
  const article=await packDocument(r.item.name,book?'book':'article',r.locale)
  if(book){
    handbook(article,r)
    return {article,cover:jacketImage(article,'front')}
  }
  const cover=await feature(article,r)
  return cover?{article,cover}:{article}
}
