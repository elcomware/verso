import { allowsCentreTint, type Layer } from './layers.ts'
import { pigments, recolour } from './elements/elementPalette.ts'
import { outlineInk } from '../typography/textOutline.ts'
import { shadeInk } from './properties.ts'
import { strokeColour, textureColour } from './shape.ts'
import type { Locale } from '../projects/model.ts'

export type Channel = 'ink' | 'elementPalette' | 'textBackground' | 'elementPaper' | 'strokeInk' | 'highlight'
  | 'gradientInk' | 'textureInk' | 'framePaper' | 'frameInk' | 'shadowInk' | 'textOutlineInk'
type Sample = {l: Layer; ink: string}
type Address = {id:string; field:Channel; pigment?:string; lang?:Locale; run?:number}
export type Swatch = {hex?:string; targets:Address[]}

export const hasCentre = (l:Layer) => allowsCentreTint(l.decoration)

// Keep empty background controls for a single layer. Only actual pigments
// appear in a group's palette. Images and logos retain their own colours.
export function selectionPaints(items:Sample[], group:boolean) {
  const swatches = new Map<string,Swatch>()
  for (const {l,ink} of items) {
    function add(field:Channel, value?:string, lang?:Locale, run?:number, pigment?:string) {
      const hex = value?.toUpperCase()
      if(group && !hex) return
      const key = group ? hex! : pigment??field
      let swatch = swatches.get(key)
      if (!swatch) swatches.set(key, swatch = {hex, targets:[]})
      swatch.targets.push({id:l.id, field, lang, run, pigment})
    }
    if (l.kind!=='brand' && l.kind!=='image' && !l.outlineOnly) add('ink',ink)
    if(l.kind==='element')for(const pigment of pigments[l.elementId!]??[]){
      add('elementPalette',l.elementPalette?.[pigment]??pigment,undefined,undefined,pigment)
    }
    if (l.gradientInk && !l.outlineOnly) add('gradientInk',l.gradientInk)
    if (l.texture && !l.outlineOnly) add('textureInk',textureColour(l,ink))
    if (l.framePaper) add('framePaper',l.framePaper)
    if (l.frameWidth) add('frameInk',l.frameInk??shadeInk)
    if (l.shadow) add('shadowInk',l.shadowInk??shadeInk)
    if (l.strokeWidth) add('strokeInk',strokeColour(l,ink))
    if ((hasCentre(l) && !l.outlineOnly) || l.kind==='element') add('elementPaper',l.elementPaper)
    if (l.kind==='text') {
      if(l.textOutlineWidth) add('textOutlineInk',outlineInk(l))
      add('textBackground',l.textBackground)
      if (l.highlight) add('highlight',l.highlight)
      if (group) for (const lang of ['en','fr'] as const) {
        l.runs?.[lang]?.forEach((r,i)=>{
          if(r.ink) add('ink',r.ink,lang,i)
          if(r.highlight) add('highlight',r.highlight,lang,i)
        })
      }
    }
  }
  return Array.from(swatches.values())
}

// An automatic outline normally follows the fill's contrast. Keep it stable
// when the user explicitly chose to replace just the fill.
export function fillPaint({l,ink}:Sample, hex:string): Partial<Layer> {
  const paint: Partial<Layer> = { ink:hex }
  if (l.strokeWidth && !l.strokeInk) paint.strokeInk = strokeColour(l,ink)
  if (l.texture && !l.textureInk) paint.textureInk = textureColour(l,ink)
  return paint
}

// A colour drag can pass through another swatch. Pin the original recipients
// until the user selects a different swatch so the other colour stays intact.
export function replaceGroupPaint(layers:Layer[], items:Sample[], swatch:Swatch, hex:string) {
  const members = new Map(items.map(item=>[item.l.id,item]))
  if (!/^#[a-f0-9]{6}$/i.test(hex) || items.some(({l})=>l.locked) || !swatch.targets.length) return
  const changed = new Map<string,Layer>()
  for (const {id,field,lang,run,pigment} of swatch.targets) {
    const item = members.get(id)
    if(!item || ((item.l.kind==='image' || item.l.kind==='brand') &&
      !['framePaper','frameInk','shadowInk'].includes(field))) return
    const original=item.l
    let layer = changed.get(id)
    if (!layer) {
      layer={...original}
      changed.set(id,layer)
    }
    if(field==='elementPalette'){
      if(!pigment||!pigments[layer.elementId!]?.includes(pigment))return
      layer.elementPalette=recolour(layer.elementPalette,pigment,hex)
      continue
    }
    if (lang===undefined || run===undefined) {
      if (field==='ink') Object.assign(layer,fillPaint({l:layer,ink:item.ink},hex))
      else layer[field]=hex
      continue
    }
    const spans=layer.runs?.[lang]
    if(!spans?.[run] || (field!=='ink' && field!=='highlight')) return
    if (spans===original.runs?.[lang]) layer.runs={...layer.runs,[lang]:[...spans]}
    layer.runs![lang]![run]={...spans[run],[field]:hex}
  }
  return layers.map(l=>changed.get(l.id)??l)
}

export function samePaint(a:Swatch,b:Swatch) {
  const t=a.targets[0]
  return b.targets.some(other=>t.id===other.id && t.field===other.field && t.lang===other.lang && t.run===other.run && t.pigment===other.pigment)
}
