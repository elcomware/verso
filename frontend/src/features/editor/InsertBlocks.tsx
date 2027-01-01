import {placed,usePlacement} from './placement'
import { lazy, Suspense, useState } from 'react'
import { ImagePlus, Type } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { Page, Format } from '../projects/model'
import { stack, type Layer } from '../layers/layers'
import { neutral } from '../brand/brand'
import {fontAvailable,renderFace} from '../typography/localFonts'
import type { Face } from '../typography/faces'
import { blockLayers, brandTypePair, brandPairAccess, brandPairText, containerChild, type InsertKind } from './insertLayouts'
import type { LayerGroup } from '../layers/layerGroupGeometry'
import type { GalleryKind } from './ToolGallery'
import './insertBlocks.css'

const Elements = lazy(() => import('../layers/elements/ElementPicker'))

type Props = {
  view: GalleryKind
  fr: boolean
  page: Page
  format: Format
  media: (pick:(url:string)=>void)=>void
  group?: LayerGroup
  addText?:()=>void
  elementOverview?:boolean
  insert: (add:Layer[], label:string, target?:Layer)=>void
}
const types = [
  ['headline','Headline','Grand titre'], ['subhead','Subheading','Sous-titre'],
  ['paragraph','Paragraph','Paragraphe'], ['kicker','Overline','Surtitre'],
  ['serif','Editorial','Éditorial'], ['signature','Signature','Signature'],
] as const
const layouts = [
  ['columns','Two columns','Deux colonnes'],
  ['three','Three columns','Trois colonnes'],
  ['article','News brief','Brève'],
  ['reading','Reading card','Fiche de lecture'],
  ['list','Numbered list','Liste numérotée'],
  ['briefing','Photo & list','Photo et liste'],
  ['aside','Image beside text','Image et texte'],
  ['feature','Image above text','Image et légende'],
] as const
type Layout = typeof layouts[number][0]

// Miniatures use the initial layout. The Inspector edits placed groups.
function LayoutSample({kind}: {kind:Layout}) {
  const accent='var(--sv-accent)'
  function lines(x:number,y:number,w:number,h:number) {
    const n=h<20 ? 3 : h<28 ? 4 : 5
    return Array.from({length:n},(_,i)=>{
      const length=w*(i===0 ? .65 : i===n-1 ? .78 : 1)
      return <rect key={i} x={x} y={y+i*h/n} width={length} height={i?2:3.8}
        rx=".8" fill={i?'currentColor':accent} opacity={i ? .47 : 1}/>
    })
  }
  function photo(x:number,y:number,w:number,h:number) {
    return <g transform={`translate(${x} ${y})`} fill={accent}>
      <rect width={w} height={h} rx="1.8" opacity=".15"/>
      <circle cx={w*.26} cy={h*.28} r={Math.min(w,h)*.12} opacity=".8"/>
      <path d={`M0 ${h} L${w*.33} ${h*.52} L${w*.48} ${h*.68} L${w*.72} ${h*.32} L${w} ${h*.7} V${h}Z`} opacity=".6"/>
    </g>
  }
  function list(x:number,w:number) {
    return [0,1,2].map(i=><g key={i} transform={`translate(${x} ${8+i*13})`}>
      <text y="5.3" fill={accent} fontSize="6.5" fontWeight="700">0{i+1}</text>
      <rect x="11" y="1.5" width={w-11} height="2.6" rx="1" opacity=".64"/>
      {i<2&&<rect y="9" width={w} height="1" opacity=".15"/>}
    </g>)
  }
  return <svg aria-hidden="true" className="ss-block-sample" viewBox="0 0 84 48" fill="currentColor">
    {kind==='article'&&<>
      <path d="M6 5h54v6H6z M6 14h72v1H6z"/>
      {lines(6,18,33,24)}{lines(45,18,33,24)}
    </>}
    {kind==='columns'&&<>{lines(6,6,33,36)}{lines(45,6,33,36)}</>}
    {kind==='three'&&<>{lines(6,6,20,36)}{lines(32,6,20,36)}{lines(58,6,20,36)}</>}
    {kind==='reading'&&<>
      <rect width="4" height="48" fill={accent}/>
      {lines(12,7,64,31)}
      <rect x="12" y="40" width="30" height="2" rx="1" opacity=".4"/>
    </>}
    {kind==='list'&&list(7,70)}
    {kind==='aside'&&<>{photo(6,6,33,36)}{lines(45,6,33,36)}</>}
    {kind==='feature'&&<>{photo(0,0,84,25)}{lines(6,30,72,15)}</>}
    {kind==='briefing'&&<>{photo(6,6,33,19)}{lines(6,28,33,15)}{list(45,33)}</>}
  </svg>
}

export function InsertBlocks({view, fr, page, format, group, media, insert, addText,elementOverview}:Props) {
  const rights=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [textFilter,filter]=useState('')
  const drag=usePlacement()
  if (!rights.enabled('tool.graphics') || !['shapes','text','layouts','elements'].includes(view)) return null
  const room = 64 - stack(page).length
  const locked = !!group?.locked
  function place(kind:InsertKind, label:string, point?:{x:number;y:number}, face?:Face,bold?:boolean) {
    if(view==='text'&&(!rights.can('projects.write')||locked||room<1))return
    const libraryItem=(view==='text'?'preset.text.':'preset.layout.')+kind
    if(!rights.requireAccess(libraryItem))return
    const add=(photo?:string)=>insert(blockLayers(kind,page,format,photo,{fr}).map(l=>({...(view==='text'?placed(l,point):l),...(face?{face}:{}),...(bold!==undefined?{bold}:{}),libraryItem})),label)
    if(kind==='aside'||kind==='feature'||kind==='briefing') media(add)
    else add()
  }
  if (view==='shapes') return group ? <section className="ss-blocks ss-block-member">
    <h3>{t('Add to','Ajouter à')} · {group.layer.folderName}</h3>
    <div className="ss-block-grid">
      <button type="button" disabled={locked || room<1}
        onClick={()=>insert([containerChild(group,format,page)],'',group.layer)}>
        <Type aria-hidden/>{t('Text','Texte')}
      </button>
      <button type="button" disabled={locked || room<1} onClick={()=>media(src =>
        insert([containerChild(group,format,page,src)],'',group.layer))}>
        <ImagePlus aria-hidden/> Image
      </button>
    </div>
  </section> : null
  if (view==='elements') return <div className="ss-blocks">
    <Suspense fallback={<small role="status">{t('Loading…', 'Chargement…')}</small>}>
      <Elements key={page.id} page={page} format={format} fr={fr} disabled={locked || room < 1} insert={insert} overview={elementOverview}/>
    </Suspense>
  </div>
  if (view==='text') {
    const term=textFilter.trim().toLocaleLowerCase()
    const matchesLabel=(label:string)=>label.toLocaleLowerCase().includes(term)
    const matches=types.filter(([,en,french])=>matchesLabel(t(en,french)))
    const basic=matches.filter(([kind])=>['headline','subhead','paragraph'].includes(kind))
    const more=matches.filter(([kind])=>!['headline','subhead','paragraph'].includes(kind))
    const plain=!!addText&&matchesLabel(t('Text box','Zone de texte'))
    // Use only the actual applied page brand and its stored fonts. The neutral
    // default is not a brand kit. Any pairing uses the actual brand fonts.
    const brand=page.brand
    const hasBrand=!!brand&&(brand.name!==neutral.name||brand.font!==neutral.font||!!brand.heading||!!brand.labelStyle)
    const branded=hasBrand?([
      ['headline',t('Brand heading','Titre de marque'),brand.heading??brand.font,true],
      ['paragraph',t('Brand body text','Corps de texte de marque'),brand.font,false],
      ...(brand.labelStyle?[['kicker',t('Brand label','Libellé de marque'),brand.labelStyle.face,brand.labelStyle.bold] as const]:[]),
    ] as const).filter(([,label])=>matchesLabel(label)||matchesLabel(brand.name)):[]
    const disabled=locked||room<1||!rights.can('projects.write')
    const pairingLabel=t('Insert brand pairing','Insérer une association typographique')
    const pairingTitle=t('Brand type pairing','Association typographique')
    const pairFonts=hasBrand&&fontAvailable(brand.heading??brand.font)&&fontAvailable(brand.labelStyle?.face??brand.font)
    const pairing=hasBrand&&brandPairAccess.every(key=>rights.enabled(key))&&
      [pairingLabel,pairingTitle,brand.name].some(matchesLabel)
    const [pairHead,pairLabel]=brandPairText(fr)
    function placePair(point?:{x:number;y:number}){
      if(!brand||!pairing||!pairFonts||disabled||room<2||!brandPairAccess.every(key=>rights.requireAccess(key)))return
      insert(brandTypePair(page,format,brand,fr,point),pairingTitle)
    }
    const hint=t('Search text styles','Rechercher des styles')
    const item=([kind,en,french]:typeof types[number])=><button key={kind} type="button"
      data-sample={kind} {...drag(point=>place(kind,t(en,french),point))} data-access={'preset.text.'+kind}
      disabled={disabled} onClick={()=>place(kind,t(en,french))}>{t(en,french)}</button>
    return <div className="ss-blocks ss-block-type">
      <input type="search" aria-label={hint} placeholder={hint} value={textFilter} onChange={e=>filter(e.target.value)}/>
      {(plain||!!basic.length)&&<section className="ss-text-section" aria-label={t('Add text','Ajouter du texte')}>
        <h3>{t('Add text','Ajouter du texte')}</h3>
        <div className="ss-block-grid ss-text-add">
          {plain&&<button type="button" data-access="tool.text" className="ss-text-box" disabled={disabled}
            onClick={()=>{if(rights.requireAccess('tool.text'))addText?.()}}><Type size={16} aria-hidden/>{t('Text box','Zone de texte')}</button>}
          {basic.map(item)}
        </div>
      </section>}
      {!!branded.length&&<section className="ss-text-section" aria-label={t('Brand styles','Styles de marque')}>
        <h3>{t('Brand styles','Styles de marque')}</h3>
        <small className="ss-text-brand-name">{brand!.name}</small>
        <div className="ss-block-grid ss-text-add">
          {branded.map(([kind,label,face,bold])=><button key={kind} type="button" data-sample={kind}
            style={{fontFamily:renderFace(face),fontWeight:bold?700:400}} data-access={'preset.text.'+kind}
            disabled={disabled||!fontAvailable(face)} {...drag(point=>{if(fontAvailable(face))place(kind,label,point,face,bold)})}
            onClick={()=>place(kind,label,undefined,face,bold)}>{label}</button>)}
        </div>
      </section>}
      {pairing&&<section className="ss-text-section" aria-label={t('Pairings','Associations')}>
        <h3>{t('Pairings','Associations')}</h3>
        <button className="ss-brand-pair" type="button" aria-label={pairingLabel}
          data-access="layer.group" disabled={disabled||room<2||!pairFonts} {...drag(placePair)}
          style={{backgroundColor:page.light?brand!.paper:brand!.ink,color:page.light?brand!.ink:brand!.paper}}
          onClick={()=>placePair()}>
          <span aria-hidden style={{fontFamily:renderFace(brand!.heading??brand!.font),fontWeight:700}}>{pairHead}</span>
          <small aria-hidden style={{fontFamily:renderFace(brand!.labelStyle?.face??brand!.font),fontWeight:brand!.labelStyle?.bold?700:400}}>{pairLabel}</small>
          <span className="ss-pair-note" aria-hidden>{t('2 editable layers','2 calques modifiables')}</span>
        </button>
      </section>}
      {!!more.length&&<section className="ss-text-section" aria-label={t('More styles','Autres styles')}>
        <h3>{t('More styles','Autres styles')}</h3>
        <div className="ss-block-grid">{more.map(item)}</div>
      </section>}
      {!plain&&!matches.length&&!branded.length&&!pairing&&<small role="status">{t('No matching text styles','Aucun style correspondant')}</small>}
    </div>
  }
  const sizes: Record<Layout, number> = {
    briefing: 14, columns: 5, three: 7,
    article: 7, reading: 5, list: 9, aside: 5, feature: 5,
  }
  return <div className="ss-blocks ss-block-grid ss-block-layouts">
    {layouts.map(([key,en,french])=><button type="button" key={key} data-access={'preset.layout.'+key} aria-label={t(en,french)}
      disabled={locked || room < sizes[key]} onClick={()=>place(key,t(en,french))}>
      <LayoutSample kind={key}/>
      <span>{t(en,french)}</span>
      {room < sizes[key] && <small>{sizes[key]} {t('layers','calques')}</small>}
    </button>)}
  </div>
}
