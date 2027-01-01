import { recipe, brandRecipe } from './recipePlan'
import { ribbons, ribbonPalette } from './ribbons'
import { maps, mapPalette } from './maps'
import type { Style } from './recipe'
import { readableLayout } from './layoutQuality'
import { fitPageTemplate } from '../catalog/pageTemplate'
import type { Collection } from '../catalog/guidedProjects'
import { compose } from '../rendering/scene'
import { formatInfo, type Format, type Page, type Platform } from '../projects/model'
import { safeArea } from '../publishing/placement'
import { neutral, type Brand } from '../brand/brand'
import type { Brief, Copy } from '../../verso-agent/index.ts'

// Existing print composition is a 1080 × 1350 native design. Fit it as
// one unit to the requested channel, then place that fitted source within
// the actual safe area. Never distort lettering or independently stretch
// the authored geometric relationships.
function channelPage(page:Page,format:Format,platform:Platform):Page{
  const [w,h]=formatInfo(format),ratio=w*1350/(h*1080)
  const sx=Math.min(1,1/ratio),sy=Math.min(1,ratio)
  const safe=safeArea(platform,format)
  const aw=1-(safe.left+safe.right)/100,ah=1-(safe.top+safe.bottom)/100
  const scale=Math.min(1,aw/sx,ah/sy)
  const dx=safe.left/100+aw/2-scale/2,dy=safe.top/100+ah/2-scale/2
  const fitted=fitPageTemplate(page,'portrait',format,page.duration)
  return {...fitted,layers:fitted.layers?.map(l=>({
    ...l,
    ...(l.x!==undefined?{x:dx+l.x*scale}:{}),
    ...(l.y!==undefined?{y:dy+l.y*scale}:{}),
    ...(l.w!==undefined?{w:Math.max(.01,l.w*scale)}:{}),
    ...(l.h!==undefined?{h:Math.max(.001,l.h*scale)}:{}),
    ...(l.size!==undefined?{size:Math.max(8,l.size*scale)}:{}),
    ...(l.tracking!==undefined?{tracking:l.tracking*scale}:{}),
  }))}
}
function readable(page:Page,format:Format,platform:Platform,lang:Brief['lang']){
  const scene=compose(page,format,lang)
  if(!readableLayout(scene))return false
  if(scene.items.some(it=>it.l.kind==='text'&&it.raw.trim()&&
    (it.l.id.startsWith('step-')&&it.size<28||it.l.id.startsWith('note-')&&it.size<24)))return false
  const {left,right,top,bottom}=safeArea(platform,format)
  const words=(s:string)=>s.trim().replace(/\s+/gu,' ')
  return scene.items.every(it=>it.l.kind!=='text'||!it.raw.trim()||words(it.rows.map(row=>row.parts.map(part=>part.value).join('')).join(' '))===words(it.raw)&&it.rows.every(row=>{
    const x=it.x+(it.w-row.width)*(it.align==='left'?0:it.align==='center'?.5:1)
    return x>=scene.w*left/100-.5&&x+row.width<=scene.w*(1-right/100)+.5&&
      it.y+row.top>=scene.h*top/100-.5&&it.y+row.top+row.size<=scene.h*(1-bottom/100)+.5
  }))
}

// Reuse the indexed composition recipe/render/fit engine, not the
// gallery's sample campaign. The brief is the deterministic recipe identity;
// only the already reviewed copy is materialized. This is not a new
// catalogue item and it carries no unreviewed assets or entitlements.
export function reviewedTemplate(copy:Copy,kind:'post'|'carousel'|'infographic',brief:Brief,platform:Platform,
  format:Format,seed:number,brand?:Brand,kit?:Brand):Page[]|undefined {
  const style:Style=brief.goal==='invite'?'bold':brief.tone==='formal'?'editorial':brief.tone==='warm'?'vintage':'modern'
  const source:Collection={name:brief.topic,sector:'',topic:brief.topic,plan:'Free',
    brand:brand?.name??neutral.name,color:brand?.accent??neutral.accent,images:[],
    title:copy.title,copy:copy.sections.map(s=>s.body),guide:copy.title,
    steps:copy.sections.map(s=>({label:s.title,detail:s.body}))}
  for(let attempt=0;attempt<4;attempt++){
    const base=recipe({item:source,kind:kind==='infographic'?'infographic':'carousel',locale:brief.lang,style},Math.floor(seed/4),(seed+attempt)%4,attempt)
    const r=brandRecipe(kind==='infographic'?mapPalette(base):ribbonPalette(base),kit)
    if(brand){r.heading=brand.heading??brand.font;r.body=brand.font}
    const snapshot=brand??{...neutral,paper:r.paper,ink:r.ink,accent:r.accent,font:r.body,heading:r.heading}
    const project=kind==='infographic'?maps(r,{copy,brand:snapshot}):ribbons(r,{kind,copy,brand:snapshot})
    const pages=project.pages.map(p=>channelPage(p,format,platform))
    if(pages.every(p=>p.layers?.length&&p.layers.length<=64&&readable(p,format,platform,brief.lang)))return pages
  }
}
