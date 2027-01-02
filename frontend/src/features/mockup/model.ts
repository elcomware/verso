import type { Format, Project } from '../projects/model.ts'

export const mockupPresets = {
  website: ['custom-1440x900','Website','Site web'],
  mobile: ['custom-390x844','Mobile app','Application mobile'],
  desktop: ['custom-1280x800','Desktop app','Application de bureau'],
  free: ['custom-1200x900','Free canvas','Toile libre'],
} as const satisfies Record<string, readonly [Format,string,string]>

export type MockupKind = keyof typeof mockupPresets
export type Prototype = { preset: MockupKind; start?: string }
export type Frame = { name?: string; layout?: 'free'|'stack'|'grid'|'flow'; gap?: number }
export type Interaction = {
  target?: string
  alt?: string
  role?: 'heading'|'paragraph'|'section'|'decorative'
  pin?: 'scale'|'left'|'right'|'stretch'
  hover?: 'lift'|'dim'
}

export function newMockup(doc:Project, preset:MockupKind): Project {
  const [format,en,fr] = mockupPresets[preset]
  return {...doc, contentType:'mockup', mockup:{preset}, format, platform:'Other',
    name: doc.locale==='fr'? fr+' sans titre' : 'Untitled '+en.toLowerCase()}
}

const identifier=(s?:string)=>s===undefined || (typeof s==='string' && /^[\w-]{1,64}$/.test(s))
const field=(s:string|undefined,max:number)=>s===undefined || (typeof s==='string' && new TextEncoder().encode(s).length<=max)
const choice=(s:string|undefined,values:string[])=>s===undefined || values.includes(s)
const record=(o:unknown)=>!!o && typeof o==='object' && !Array.isArray(o)

// A link can be temporarily unresolved while a page is deleted or restored.
// Keep the draft editable. Preview and export must diagnose missing targets.
export function validPrototype(p:Project):boolean {
  const m=p.mockup
  if(p.contentType==='mockup'){
    if(!m || !record(m) || typeof m.preset!=='string' || !Object.hasOwn(mockupPresets,m.preset) ||
       !identifier(m.start) || p.schema!==2 || p.videoProject || p.creativeMode) return false
  } else if(m!==undefined) return false
  for(const page of p.pages){
    if(m && page.timing?.source) return false
    const f=page.frame
    if(f!==undefined && (!m || !record(f) || !field(f.name,240) ||
       !choice(f.layout,['free','stack','grid','flow']) ||
       (f.gap!==undefined && (!Number.isInteger(f.gap)||f.gap<0||f.gap>240)))) return false
    for(const {interaction:i} of page.layers??[]){
      if(i!==undefined && (!m || !record(i) || !identifier(i.target) || !field(i.alt,1024) ||
        !choice(i.role,['heading','paragraph','section','decorative']) ||
        !choice(i.pin,['scale','left','right','stretch']) || !choice(i.hover,['lift','dim']))) return false
    }
  }
  return true
}
