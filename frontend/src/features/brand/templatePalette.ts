import { brandLocked, contrast, mix, neutral, type Brand } from './brand.ts'
import type { Page, Project } from '../projects/model.ts'
import type { Layer } from '../layers/layers.ts'

export function over(surface:string,b:Brand) {
  const choices=[b.ink,b.paper].sort((x,y)=>contrast(y,surface)-contrast(x,surface))
  return choices.find(x=>contrast(x,surface)>=4.5) ??
    (contrast('#ffffff',surface)>contrast('#000000',surface)?'#ffffff':'#000000')
}
export function legibleTint(ink:string,surface:string,b:Brand,goal=4.5) {
  if(contrast(ink,surface)>=goal)return ink
  const target=over(surface,b)
  for(let n=1;n<20;n++){
    const test=mix(ink,target,n/20)
    if(contrast(test,surface)>=goal)return test
  }
  return target
}
const originalTones=['#5436c2','#006b60','#af3825','#3855ac','#943258']
const originalTints=['#e6e0fe','#d4f2e6','#ffdfc9','#dfe8fd','#ffe0eb']
function processPalette(b:Brand) {
  const tones=[0,.34,.13,.49,.23].map(t=>!t?b.accent:mix(b.accent,b.ink,t))
  const tints=tones.map(c=>mix(b.paper,c,.135))
  return {
    tones,tints,
    symbols:tones.map((c,i)=>legibleTint(c,tints[i],b,3)),
    body:legibleTint(mix(b.ink,b.paper,.16),b.paper,b),
    divider:mix(b.paper,b.ink,.16),
    label:legibleTint(b.accent,b.paper,b),
  }
}

// Map template pigments when making a copy or explicitly applying a palette.
// Ordinary edits and saving a kit never recolour an existing project.
export function pageColours(page:Page,b:Brand):Page {
  if(brandLocked(page))return page
  const previous=page.brand
  const {extraSwatches:oldExtras,...prior}=previous??neutral
  const brand={...prior,name:b.name,ink:b.ink,accent:b.accent,paper:b.paper,
    ...(b.extraSwatches?.length?{extraSwatches:[...b.extraSwatches]}:{})}
  const layers=page.layers??[]
  const indigo=page.edition==='indigo-wave'
  const violet=layers.some(l=>l.libraryPack==='Violet Grid'&&l.id==='grid')
  const coral=layers.some(l=>l.libraryPack==='Coral Noir'&&['halftone','diagonalField','halftoneBand','halftoneShort'].includes(l.id))
  const process=layers[0]?.id==='process-mark'||page.fill?.toLowerCase()==='#f9f7f2'&&layers.some(l=>l.name==='Icon')
  const field=layers.some(l=>l.id==='diagonalField')
  const edge=layers.some(l=>l.id==='taperedEdge')
  const disc=layers.some(l=>l.id==='coral-disc')
  const now=processPalette(b),old=previous&&processPalette(previous)
  const edition=layers.some(l=>l.id.startsWith('ed-'))
  const tab=(kit:Brand)=>over(kit.accent,kit)
  // Keep type attached to the correct surface even if two old colours match.
  // Explicit edits that no longer match the previous role keep their colour.
  function editionInk(id:string,kit:Brand) {
    const role=id.split('-')[1]
    if(role==='tab')return over(tab(kit),kit)
    if(role==='mark'||role==='tabbase')return tab(kit)
    if(role==='fold')return mix(tab(kit),'#000000',.48)
    const field=role?.match(/^(on|tint)(ink|paper|accent)$/)
    if(!field)return
    const face=kit[field[2] as 'ink'|'paper'|'accent']
    return field[1]==='on'?over(face,kit):legibleTint(kit.accent,face,kit)
  }
  const accentText=over(b.accent,b)
  const panel=mix(b.ink,b.accent,.33)
  const pairs=new Map<string,string>()
  function add(from:string|undefined,to:string){if(from)pairs.set(from.toLowerCase(),to)}
  if(edition&&previous){
    for(const strength of [.48,.86])add(mix(previous.ink,previous.accent,strength),mix(b.ink,b.accent,strength))
  }
  if(indigo){
    add('#393984',b.ink);add('#171550',b.ink);add('#ffffff',b.paper);add('#ffbb14',b.accent)
    const derived=(kit:Brand)=>[mix(kit.ink,'#000000',.14),mix(kit.ink,kit.paper,.13),
      legibleTint(mix(kit.paper,kit.ink,.06),kit.ink,kit,5),legibleTint(kit.accent,kit.ink,kit,5)]
    const tones=derived(b), prior=previous&&derived(previous)
    for(const [i,c] of ['#302f79','#5552a4','#f1f0ff'].entries())add(c,tones[i])
    prior?.forEach((c,i)=>add(c,tones[i]))
  }
  if(violet||coral){
    add('#ffffff',b.paper)
    add('#100236',b.ink);add('#171720',b.ink);add('#060526',b.ink)
    add('#260b70',panel)
    add('#4e36db',b.accent);add('#5945dc',b.accent);add('#fe4258',b.accent)
    if(previous)add(mix(previous.ink,previous.accent,.33),panel)
  }
  if(process){
    add('#f9f7f2',b.paper);add('#15143a',b.ink)
    for(const c of ['#44435b','#42415c',old?.body])add(c,now.body)
    for(const c of ['#d7d4e2','#e4e2eb',old?.divider])add(c,now.divider)
    for(let i=0;i<5;i++){
      add(originalTones[i],now.tones[i]);add(originalTints[i],now.tints[i])
      add(old?.tones[i],now.tones[i]);add(old?.tints[i],now.tints[i])
      add(old?.symbols[i],now.symbols[i])
    }
  }
  add(previous?.ink,b.ink);add(previous?.paper,b.paper);add(previous?.accent,b.accent)
  const map=(c:string)=>pairs.get(c.toLowerCase())??c
  function paint(l:Layer,index:number):Layer {
    if(l.locked)return l
    const next={...l}
    for(const key of ['frameInk','framePaper','shadowInk','textOutlineInk'] as const){
      const src=l[key]
      if(src)next[key]=map(src)
    }
    if(l.kind==='image'||l.kind==='brand')return next
    for(const key of ['ink','elementPaper','strokeInk','textBackground','highlight','gradientInk','textureInk'] as const){
      const src=l[key]
      if(src)next[key]=map(src)
    }
    if(l.elementPalette)next.elementPalette=Object.fromEntries(
      Object.entries(l.elementPalette).map(([source,hex])=>[source,map(hex)]))
    if(l.ink){
      const id=l.id
      if(edition&&previous&&id.startsWith('ed-')){
        const expected=editionInk(id,previous)
        if(expected)next.ink=l.ink.toLowerCase()===expected.toLowerCase()?editionInk(id,b):l.ink
      }
      if(indigo&&l.kind==='text'){
        // Repeated palettes can collapse several pigments to a single ink.
        // Keep the lettering tied to its surface, preserving custom swatches.
        const role=id.split('__')[0].replace(/^iw[1-5]-/,'')
        const accentLabel=role==='cta-words'||role==='thanks'
        const kicker=['kicker','lead','note'].includes(role)
        const expected=(kit:Brand)=>accentLabel?over(kit.accent,kit):role==='number'?over(kit.paper,kit):
          kicker?legibleTint(kit.accent,kit.ink,kit,5):
          role==='body'||role==='page'?legibleTint(mix(kit.paper,kit.ink,.06),kit.ink,kit,5):over(kit.ink,kit)
        const source=previous?expected(previous):accentLabel||role==='number'?'#171550':kicker?'#ffbb14':
          role==='body'||role==='page'?'#f1f0ff':'#ffffff'
        if(l.ink.toLowerCase()===source.toLowerCase())next.ink=expected(b)
      }
      if(violet&&l.libraryPack==='Violet Grid'){
        if(id==='digit'||id.startsWith('arrow-'))next.ink=accentText
        if(l.kind==='text'&&next.ink===b.ink&&id!=='digit')next.ink=legibleTint(b.ink,b.paper,b)
      }
      if(coral&&l.libraryPack==='Coral Noir'){
        if((field&&(l.field==='title'||l.field==='body'||id.startsWith('outline-')))||
          (edge&&['follow-word','us-word'].includes(id))||
          (disc&&['badge-rate','off','seal-rule'].includes(id)))next.ink=accentText
        else if(l.kind==='text'&&next.ink===b.accent)next.ink=legibleTint(b.accent,b.ink,b)
        else if(l.kind==='text'&&next.ink===b.paper)next.ink=legibleTint(b.paper,b.ink,b)
      }
      if(process){
        if(l.kind==='text'&&l.align==='right'&&index===2)next.ink=now.label
        if(l.kind==='text'&&next.ink===b.ink)next.ink=legibleTint(b.ink,b.paper,b)
        if(l.kind==='text'&&l.align==='center'&&layers[index-1]?.kind==='box'){
          const badge=layers[index-1]
          if(badge.ink)next.ink=over(badge.locked?badge.ink:map(badge.ink),b)
        }
        if(l.kind==='element'&&l.elementId!==23){
          const n=now.tones.indexOf(next.ink!)
          if(n!==-1)next.ink=now.symbols[n]
        }
      }
    }
    if(l.runs){
      const runs={...l.runs}
      for(const lang of ['en','fr'] as const)if(runs[lang])runs[lang]=runs[lang]!.map(s=>({
        ...s,...(s.ink?{ink:edition&&previous&&l.id.startsWith('ed-onink-')&&s.ink===legibleTint(previous.accent,previous.ink,previous)
          ?legibleTint(b.accent,b.ink,b):map(s.ink)}:{}),...(s.highlight?{highlight:map(s.highlight)}:{})
      }))
      next.runs=runs
    }
    return next
  }
  return {...page,brand,...(page.fill?{fill:map(page.fill)}:{}),...(page.layers?{layers:page.layers.map(paint)}:{})}
}
export function templateColours(doc:Project,b?:Brand|null):Project {
  return b?{...doc,pages:doc.pages.map(p=>pageColours(p,b))}:doc
}
