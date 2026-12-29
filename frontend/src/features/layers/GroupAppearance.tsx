import { useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ChevronDown, Blend, Grid3X3 as Texture, Layers2, Bold, Frame, Image, Italic, Plus, Radius, Type, Underline } from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import { BorderControls, FinishControls } from '../canvas/ShapeControls'
import { FontPicker } from '../typography/FontPicker'
import type { Page } from '../projects/model'
import { Num } from '../../ui/NumberField'
import { PaintField } from '../../ui/PaintField'
import { GroupSection } from './GroupSections'
import { backPanel, editMembers, withBackPanel } from './groupEdits'
import { stack, update, type Layer } from './layers'
import { radiusOf } from './shape'
import { BlendField, ShadowFields } from '../canvas/LayerFields'
import { canFinish } from './properties'

type Props={
  a:ReturnType<typeof useCanvas>;page:Page;change:(patch:Partial<Page>,record?:boolean)=>void;allowPanel:boolean
}

export function GroupAppearance({a,page,change,allowPanel}:Props){
  const {fr,scene}=a
  const group=a.group!
  const {items,locked}=group
  const key=group.layer.folderId!
  const t=(en:string,french:string)=>fr?french:en
  const [error,warn]=useState(false)
  const [colour,show]=useState(false)
  const panel=backPanel(group)
  const shape=panel&&canFinish(panel.l)?panel:undefined
  const palette=page.brand?[page.brand.ink,page.brand.paper,page.brand.accent]:[]
  const patch=(next:Partial<Layer>,record?:boolean)=>{
    if(!locked&&panel)change(update(page,panel.l,next),record)
  }
  const add=()=>{
    const layers=withBackPanel(page,scene,group,page.brand?.paper??'#ffffff')
    if(layers)change({layers})
    else warn(true)
  }
  const available=allowPanel&&!page.containers?.some(c=>c.id===key&&c.layout)
  const opacity=items[0].l.opacity??1
  const mixed=items.some(it=>(it.l.opacity??1)!==opacity)
  const type=items.filter(it=>it.l.kind==='text')
  const apply=(patch:Partial<Layer>,kind?:Layer['kind'])=>{
    const layers=editMembers(page,key,patch,kind)
    if(layers)change({layers})
  }
  const text=(patch:Partial<Layer>)=>apply(patch,'text')
  return <>
    {(panel||available)&&<GroupSection tab="Appearance" icon={Image} title={t('Background','Arrière-plan')}
      keywords="background colour picture photo image fond couleur radius round corners rayon coins" locked={locked}>
      {!panel?<button data-access="action.layers.add_background" type="button" className="pe-btn" onClick={add} disabled={stack(page).length>=64}>
        <Plus/>{t('Add background','Ajouter un fond')}</button>:<>
        {shape&&<>
          {!shape.l.outlineOnly&&<>
            <div className="pe-shape-value">
              <small>{t('Colour','Couleur')}</small>
              <button type="button" className="pe-shape-tone" aria-expanded={colour}
                aria-label={t('Background colour','Couleur de fond')+' · '+shape.ink} onClick={()=>show(!colour)}>
                <i style={{backgroundColor:shape.ink}}/>{shape.ink.toUpperCase()}<ChevronDown aria-hidden/>
              </button>
            </div>
            {colour&&<PaintField name={t('Background colour','Couleur de fond')}
              value={shape.ink} palette={palette} change={ink=>patch({ink})}/>}
          </>}
          <div className="pe-shape-value">
            <small>{t('Corner radius','Rayon des coins')}</small>
            <Num text={t('Corner radius','Rayon des coins')} caption={<Radius/>} min={0} max={50} unit="%"
              value={radiusOf(shape.l)} change={cornerRadius=>patch({cornerRadius})}/>
          </div>
        </>}
        <button data-access="action.layers.edit_background_layer" type="button" className="pe-btn" onClick={()=>a.selectMember(panel.l.id)}>
          <Image/>{t('Edit background layer','Modifier le calque de fond')}
        </button>
      </>}
      {!panel&&error&&<small role="alert">{t('Move the group inside the page first.','Replacez le groupe sur la page.')}</small>}
    </GroupSection>}
    {shape&&<GroupSection tab="Appearance" icon={Frame} title={t('Border','Contour')}
      keywords="border stroke width style edges dashed dotted colour contour épaisseur bords pointillés couleur" locked={locked}>
      <BorderControls item={shape} scene={scene} fr={fr} patch={patch} palette={palette}/>
    </GroupSection>}
    {shape&&!shape.l.outlineOnly&&<GroupSection tab="Appearance" icon={Texture} title={t('Gradient and texture','Dégradé et texture')}
      keywords="gradient pattern texture fill dots lines angle dégradé motif points lignes" locked={locked}>
      <FinishControls item={shape} scene={scene} fr={fr} patch={patch} palette={palette}/>
    </GroupSection>}
    {panel&&<GroupSection tab="Appearance" icon={Layers2} title={t('Background shadow','Ombre du fond')}
      keywords="shadow size opacity offset blur colour blend mode fusion ombre taille opacité flou couleur" locked={locked}>
      <ShadowFields a={{...a,item:panel,patch}}/>
      <BlendField a={{...a,item:panel,patch}}/>
    </GroupSection>}
    <GroupSection tab="Appearance" icon={Blend} title={t('Layer opacity','Opacité des calques')}
      keywords="layer opacity transparency opacité transparence" locked={locked}>
      {mixed?<label className="ss-mixed-opacity">
        {t('Mixed values','Valeurs mixtes')}
        <input data-access="layer.opacity" type="number" min={0} max={100} placeholder="%" aria-label={t('Layer opacity','Opacité des calques')}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
          onBlur={e=>{
            const n=e.currentTarget.valueAsNumber
            if(Number.isFinite(n))apply({opacity:Math.min(100,Math.max(n,0))/100})
          }}/>
      </label>:<Num text={t('Layer opacity','Opacité des calques')} caption={<Blend/>} unit="%" min={0} max={100}
        value={opacity*100} change={n=>apply({opacity:n/100})}/>}
      <small>{t('Applies to each layer in this group.','S’applique à chaque calque du groupe.')}</small>
    </GroupSection>
    {!!type.length&&<GroupSection tab="Appearance" icon={Type} title={t('Text','Texte')} detail={type.length}
      keywords="typeface font alignment weight bold italic underline famille police alignement gras italique souligné" locked={locked}>
      <FontPicker fr={fr} label={t('Group typeface','Police du groupe')} value={type[0].face} onChange={face=>text({face})}/>
      {type.some(it=>it.face!==type[0].face)&&<small>{t('Several fonts in use. Choosing one applies it to all text layers.','Plusieurs polices. Le choix s’applique à tous les textes.')}</small>}
      <div className="ss-matrix">
        {([['bold',Bold,t('Bold','Gras')],['italic',Italic,t('Italic','Italique')],['underline',Underline,t('Underline','Souligner')]] as const)
          .map(([field,Icon,label])=>{
            const count=type.filter(it=>field==='bold'?it.bold:it.l[field]).length
            return <button type="button" className="pe-btn" key={field} aria-label={label} title={label}
              aria-pressed={count===type.length?true:count?'mixed':false} onClick={()=>text({[field]:count!==type.length})}>
              <Icon aria-hidden/></button>
          })}
        {([['left',AlignLeft,t('Align text left','Texte à gauche')],['center',AlignCenter,t('Centre text','Centrer le texte')],
          ['right',AlignRight,t('Align text right','Texte à droite')]] as const).map(([align,Icon,label])=>
          <button type="button" key={align} className="pe-btn" title={label} aria-label={label}
            aria-pressed={type.every(it=>it.align===align)} onClick={()=>text({align})}><Icon aria-hidden/></button>)}
      </div>
    </GroupSection>}
  </>
}
