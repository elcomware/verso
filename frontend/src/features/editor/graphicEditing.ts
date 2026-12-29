import { graphics, graphicNames, graphicDefaults, graphicStyle, graphicLayers,
  type Graphic, type GraphicData, type GraphicStyle } from '../catalog/graphicLayers.ts'
import { stack, validLayers, type Layer } from '../layers/layers.ts'
import { inFolder } from '../layers/folderTree.ts'
import { formatInfo, type Format, type Locale, type Page } from '../projects/model.ts'
import { reviseRichText } from '../typography/richStyle.ts'

type Position = GraphicStyle['position'] | 'custom'
export type GraphicDraft = { data: GraphicData; position: Position; theme: GraphicStyle['theme']; accent: string }
type Selection = {
  name: Graphic; folder: string; lang: Locale; format: Format
  parts: Map<string,Layer>; original: GraphicDraft
}
const index = (layers: Layer[]) => new Map(layers.map(l=>[l.name!,l]))
const bars = [
  ['Progress','Track','Percent'], ['Bar 1','Track 1','Value 1'],
  ['Bar 2','Track 2','Value 2'], ['Bar 3','Track 3','Value 3'],
]
const accentPart = (key:string)=>/^(Progress|Bar [123]|Marker [123]|Divider|Accent|Date block|Action block|Rule)$/.test(key)
function placement(panel:Layer, format:Format) {
  const [w,h]=formatInfo(format)
  const free=1-panel.h!
  const inset=Math.min(.068,86*w/(1080*h),free/2)
  return {top:inset,middle:free/2,bottom:free-inset}
}

// Match the native layers, not a user-editable group title. A broken group
// can still be edited by hand, but must never be rebuilt over the user's work.
export function readGraphic(page:Page, folder:string, lang:Locale, format:Format):Selection|undefined {
  const members=stack(page).filter(l=>inFolder(l,folder))
  const parts=index(members)
  const panel=parts.get('Panel')
  if (!panel || parts.size!==members.length || members.some(l=>l.folderId!==folder || l.field ||
    l.decoration || !l.name || l.x==null || l.y==null || !l.w || (l.kind==='box'?!l.h:!l.size))) return
  const name=graphicNames.find(key=>graphics[key].every(f=>parts.get(f.name)?.kind==='text'))
  if (!name) return
  const data:GraphicData={}
  for (const field of graphics[name]) {
    let value=parts.get(field.name)![lang] ?? ''
    if(field.name==='Percent') value=value.replace(/%$/,'')
    data[field.name]=value.replace(/\s+/g,' ').trim()
  }
  const style=graphicStyle(page)
  const schema=index(graphicLayers(name,graphicDefaults(name,lang),style,format))
  if(members.some(l=>schema.get(l.name!)?.kind!==l.kind)) return
  for (const key of schema.keys()) {
    // Older graphics omit an empty bar altogether.
    if(!parts.has(key) && !bars.some(([bar,,value])=>key===bar && data[value]==='0')) return
  }
  const accent=[...parts.values()].find(l=>accentPart(l.name!))
  const positions=placement(panel,format)
  const position=(Object.keys(positions) as GraphicStyle['position'][]).find(key=>Math.abs(positions[key]-panel.y!)<1e-5)
  return {name,lang,format,folder,parts,original:{data,position:position??'custom',
    theme:panel.ink?.toLowerCase()==='#192126'?'dark':'light',accent:accent?.ink??style.accent}}
}

export function editGraphic(page:Page, selected:Selection, draft:GraphicDraft,
  measure?:Parameters<typeof graphicLayers>[4]):Layer[] {
  const {name,lang,folder,format,parts,original}=selected
  const fr=lang==='fr'
  const source=stack(page)
  const members=source.filter(l=>inFolder(l,folder))
  if(members.length!==parts.size || members.some(l=>l.locked || parts.get(l.name!)!==l))
    throw Error(fr?'Sélectionnez un groupe déverrouillé.':'Select an unlocked, unchanged graphic.')
  const panel=parts.get('Panel')!
  const style={...draft,position:draft.position==='custom'?'bottom' as const:draft.position}
  const defaults=graphicDefaults(name,lang)
  const base=index(graphicLayers(name,defaults,{...original,position:style.position},format,measure))
  const fields=graphics[name]
  const changed=(key:string)=>draft.data[key]!==original.data[key]
  const valuesChanged=fields.some(f=>f.max!==undefined && changed(f.name))
  // An unrelated styling change must not validate, wrap or replace manually edited copy.
  const values={...defaults}
  for(const f of fields) if(changed(f.name) || (valuesChanged && f.max!==undefined)) values[f.name]=draft.data[f.name]
  const next=index(graphicLayers(name,values,style,format,measure))
  const dy=draft.position==='custom'||draft.position===original.position?0:placement(panel,format)[draft.position]-panel.y!
  const scale=panel.w!/base.get('Panel')!.w!
  const edits=new Map<string,Layer>()
  const additions=new Map<string,Layer>()
  for(const [key,l] of parts) {
    const out={...l}, before=base.get(key)!, after=next.get(key)
    if(dy) out.y=l.y!+dy
    if(draft.theme!==original.theme || draft.accent!==original.accent) {
      if(accentPart(key) && draft.accent!==original.accent) out.ink=draft.accent
      else if(after && before.ink!==after.ink && (key==='Panel' ||
        before.ink?.toLowerCase()===l.ink?.toLowerCase())) out.ink=after.ink
    }
    if(after && l.kind==='text' && changed(key)) {
      const text=after[lang]!
      for (const locale of ['en','fr'] as const) {
        if(locale!==lang && l[locale]!==l[lang]) continue
        out[locale]=text
        if(l.runs?.[locale]?.length)
          out.runs={...out.runs,[locale]:reviseRichText(l.runs[locale],l[locale]??'',text)}
      }
      // Centre edited text inside its existing slot, including after a resize.
      const [w,h]=formatInfo(format)
      const unit=Math.min(w/(1080*h),.001)*(l.leading??1.14)
      const count=(s:string)=>s.split('\n').length
      out.size=Math.max(8,Math.min(l.size!,after.size!*scale))
      out.y=out.y!+(count(l[lang]??'')*l.size!-count(text)*out.size)*unit/2
    }
    edits.set(key,out)
  }
  if(valuesChanged) {
    const maximum=name==='Progress bar'?100:Math.max(1e-9,...[1,2,3].map(i=>Number(values['Value '+i])))
    for (const [bar,track,key] of bars) {
      const rail=edits.get(track)
      if(!rail) continue
      const width=rail.w!*Number(values[key])/maximum
      let item=edits.get(bar)
      if(!item) {
        if(!width) continue
        item={...rail,id:next.get(bar)!.id,name:bar,ink:draft.accent}
        additions.set(rail.id,item)
      }
      // Keep IDs, styles and timing on zero bars so they can grow again.
      item.w=Math.max(.01,width)
      if(width<.01) item.opacity=width/.01
      else if(parts.get(bar)?.w===.01) item.opacity=1
    }
  }
  const layers=source.flatMap(l=>{
    if(l.folderId!==folder) return [l]
    const out=edits.get(l.name!)!, add=additions.get(l.id)
    return add?[out,add]:[out]
  })
  if(layers.length>64) throw Error(fr?'Limite de 64 calques.':'This page can hold 64 layers.')
  if(!validLayers({...page,layers})) throw Error(fr?'Vérifiez la taille et la position.':'Check the size and position.')
  return layers
}
