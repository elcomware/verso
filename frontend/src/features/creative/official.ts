import {rekey} from '../projects/verso.ts'
import { readArticleFile } from '../articles/articlePlan.ts'
import { importProject, type Locale, type Project } from '../projects/model.ts'

export const formats = {
  posters:'poster', carousels:'carousel', diagrams:'diagram', infographics:'infographic',
  articles:'article', books:'book', whiteboard:'video', 'animation-2d':'video', 'animation-3d':'video', video:'video',
} as const
export type Starter = {
  schema:1; revision:number; id:string; format:keyof typeof formats
  names:Record<Locale,string>; documents:Record<Locale,string>; preview:number
  industry:string; style:string; capability:'design'|'writing'|'video'; gate:string
  license:string; dependencies:{id:string;revision:string}[]
}

// Only build-inventoried sources enter here. Parse anew on each use: child
// IDs are project scoped (including motion anchors and container links).
export function readStarter(m:Starter, raw:string, locale:Locale, resources:readonly {id:string;sha256:string}[]) {
  const kind=formats[m.format]
  if(m.schema!==1 || !Object.hasOwn(formats,m.format) || !Number.isSafeInteger(m.revision) || m.revision<1 ||
    !m.names.en || !m.names.fr || !m.gate.startsWith('template.') || !m.license ||
    !Number.isInteger(m.preview) || m.preview<0 ||
    !m.dependencies.every(d=>resources.some(r=>r.id===d.id && r.sha256===d.revision)))
    throw Error('Invalid starter or missing dependency')
  if(kind==='article'||kind==='book'){
    const a=readArticleFile(raw)
    if(m.capability!=='writing'||a.kind!==kind||a.locale!==locale||a.site||a.scheduledAt)throw Error('Invalid writing starter')
    return a
  }
  const p=importProject(raw)
  if(p.contentType!==kind||!!p.videoProject!==(kind==='video')||m.capability!==(p.videoProject?'video':'design')||
    !p.pages[m.preview]||p.pages.some(page=>page.timing?.source))throw Error('Invalid design starter')
  return rekey({...p,locale,name:m.names[locale]})
}


// Bound rendered thumbnails without losing access to the authored sequence.
export function starterStoryboard(doc:Project, selected:number) {
  const first=Math.min(Math.max(0,selected-2),Math.max(0,doc.pages.length-5))
  return doc.pages.slice(first,first+5).map((page,offset)=>{
    const index=first+offset
    const text=page[doc.locale]
    const fallback=doc.videoProject?(doc.locale==='fr'?'Scène':'Scene'):'Page'
    return {page,index,title:text.title?.trim()||text.alt?.trim()||fallback+' '+(index+1)}
  })
}
