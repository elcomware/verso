import {CanvasSampler} from './CanvasSampler'
import { useLayoutEffect, useRef } from 'react'
import { Palette, X } from 'lucide-react'
import { PaintField } from '../../ui/PaintField'
import { useTemplateColours } from '../brand/TemplateColours'
import { pigments } from '../layers/elements/elementPalette'
import { hasCentre, samePaint, selectionPaints, type Swatch } from '../layers/selectionPaint'
import type { useCanvas } from './Canvas'
import './selectionColours.css'

type Engine = ReturnType<typeof useCanvas>

export function selectionColours(a: Engine) {
  const {item,group}=a
  if (!item) return []
  if (group) return selectionPaints(group.items,true)
  const ink=(a.words ? a.selectedStyle.ink : a.ink.ink) ?? item.ink
  return selectionPaints([{l:item.l,ink}],false)
}

export function activePaint(a:Engine, entries=selectionColours(a)) {
  const target=a.paintTarget
  return !(a.group?.locked ?? a.item?.l.locked) && target && entries.find(s=>samePaint(target,s))
}

function caption(a: Engine, s: Swatch) {
  const l=a.item!.l, fr=a.fr
  if (a.group) return fr?'Couleur du groupe':'Group colour'
  switch (s.targets[0].field) {
    case 'elementPalette': return 'Illustration'
    case 'gradientInk': return fr?'Dégradé':'Gradient'
    case 'textureInk': return fr?'Motif':'Texture'
    case 'framePaper': return fr?'Fond':'Background'
    case 'textOutlineInk': return fr?'Contour du texte':'Glyph outline'
    case 'frameInk': return fr?'Bordure':'Frame'
    case 'shadowInk': return fr?'Ombre':'Shadow'
    case 'strokeInk': return fr?'Contour':'Border'
    case 'highlight': return fr?'Surlignage':'Highlight'
    case 'elementPaper':
      if (hasCentre(l)) return 'Centre'
      return fr?'Fond':'Background'
    case 'textBackground': return fr?'Fond':'Background'
    case 'ink':
      if (pigments[l.elementId!]) return fr?'Contour':'Outline'
      if (l.kind==='text') return a.words ? (fr?'Sélection':'Selection') : (fr?'Texte':'Text')
      if (hasCentre(l)) return fr?'Bords':'Edges'
      if (l.decoration==='grid') return fr?'Grille':'Grid'
      if (l.kind==='line') return fr?'Trait':'Line'
      return fr?'Remplissage':'Fill'
  }
}

function Chip({hex}:{hex?:string}) {
  return <i aria-hidden="true" className={'ss-colour-chip'+(!hex?' empty':'')} style={{backgroundColor:hex}}/>
}

export function ColourShortcut({a, details}:{a:Engine; details:()=>void}) {
  const entries=selectionColours(a)
  if (!entries.length) return null
  const label=a.fr?'Couleurs':'Colours'
  const title=a.fr?'Modifier les couleurs':'Edit colours'
  return <button type="button" className="pe-btn ss-colour-shortcut" title={title} aria-label={title}
    disabled={a.group?.locked ?? a.item?.l.locked}
    onClick={()=>{a.showPaint(entries[0]); details()}}>
    <span>{entries.slice(0,3).map((s,i)=><Chip key={i} hex={s.hex}/>)}</span>
    <b>{label}</b>
  </button>
}

export function SelectionColours({a,fill=false,phone=false,hideLabel=false}:{a:Engine;fill?:boolean;phone?:boolean;hideLabel?:boolean}) {
  const {brand}=useTemplateColours()
  const palette=[a.pageBrand,brand].flatMap(b=>b?[b.accent,b.ink,b.paper]:[])
  const host=useRef<HTMLDivElement>(null)
  const gesture=useRef<symbol|undefined>(undefined)
  const {item,group,fr,paintTarget:target,showPaint}=a
  const entries=selectionColours(a)
  const locked=group?.locked ?? item?.l.locked
  const selected=activePaint(a,entries)
  const handle=group?.layer.folderId || item?.l.id
  useLayoutEffect(()=>{
    const panel=host.current?.closest('.pe-inspect')
    if (panel) panel.scrollTop=0
    gesture.current=undefined
  },[handle,target])
  if (!entries.length) return null
  const label=fill?(fr?'Remplissage':'Fill'):(fr?'Couleurs':'Colours')
  const clear=selected&&!group&&['elementPaper','textBackground','highlight','framePaper'].includes(selected.targets[0].field)
  return <div className="ss-selection-colours" ref={host} role="group" aria-label={label}>
    <div className="ss-colour-row" data-hide-label={hideLabel||undefined}>
      {!hideLabel&&<strong>{!fill&&<Palette size={15}/>}{label}</strong>}
      <div className="ss-colour-list">
        {entries.map((s,index)=>{
          const text=caption(a,s)
          const title=text+' · '+(s.hex??(fr?'Aucune':'None'))
          return <button type="button" disabled={locked} key={index} title={title}
            aria-label={title} aria-expanded={s===selected}
            onClick={()=>showPaint(s===selected?undefined:s)}>
            <Chip hex={s.hex}/>{fill&&s.hex&&index===0?<span>{s.hex.toUpperCase()}</span>:!group&&entries.length<=2?text:''}
          </button>
        })}
      </div>
      {selected&&<button type="button" aria-label={fr?'Fermer les couleurs':'Close colours'}
        className="ss-paint-close" onClick={()=>showPaint(undefined)}><X size={15}/></button>}
    </div>
    {selected&&target&&<div className="ss-paint-expanded"
      onFocusCapture={e=>{gesture.current=e.target.matches('input[type=color]')?Symbol():undefined}}
      onBlurCapture={()=>{gesture.current=undefined}}>
      <CanvasSampler a={a} target={selected} key={JSON.stringify([target.targets,selected.hex])}/>
      <PaintField key={target.targets[0].id+target.targets[0].field+(target.targets[0].pigment??'')} name={caption(a,selected)}
        value={selected.hex} palette={palette} expandSpectrum={fill||phone} compactSpectrum={fill||phone}
        change={hex=>a.changePaint(target,hex,gesture.current)}
        clear={clear?()=>a.changePaint(target):undefined}/>
      {!group&&selected.targets[0].pigment&&<button type="button" className="pe-btn"
        disabled={selected.hex===selected.targets[0].pigment} onClick={()=>a.changePaint(target)}>
        {fr?'Rétablir cette couleur':'Restore this colour'}
      </button>}
      {group&&<small>{fr?'Modifie cette couleur dans ce groupe uniquement.':'Replaces this colour in this group only.'}</small>}
    </div>}
  </div>
}
