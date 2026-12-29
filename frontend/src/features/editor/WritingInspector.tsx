import { AlignLeft, AlignCenter, AlignRight, Baseline, ChevronRight, CopyPlus, Eye, EyeOff,
  Group, Image, LetterText, LockKeyhole, LockKeyholeOpen, MoveVertical, Shapes, Table2, Trash2, Type } from 'lucide-react'
import type { EditorProps } from '../../app/types'
import { Num } from '../../ui/NumberField'
import type { Page } from '../projects/model'
import type { Emphasis, Layer } from '../layers/layers'
import type { useCanvas } from '../canvas/Canvas'
import { PhotoSource } from '../canvas/PhotoControls'
import { labels } from '../articles/ArticleElements'
import { LetterTools } from '../typography/LetterTools'
import type { LetterCase } from '../typography/richStyle'
import { FontPicker } from '../typography/FontPicker'
import { paragraphKinds, styleBlock, type ParagraphKind } from './writingBlocks'
import { WritingTable, writingTable } from './WritingTable'
import { InspectorFold } from './InspectorFold'

type Props={
  a:ReturnType<typeof useCanvas>; page:Page; x:EditorProps; selected?:Layer
  label:(l:Layer)=>string; style:Emphasis; range:boolean; setRange:(v:[number,number])=>void; source:boolean
  emphasize:(props:Emphasis)=>void; casing:(mode:LetterCase)=>void
  add:()=>void; returnToPage:()=>void
  change:(doc:Partial<Page>,remember?:boolean,step?:symbol)=>void
}

export function WritingInspector({a,page,x,selected:l,label,style,range,setRange,source,emphasize,casing,add,returnToPage,change}:Props) {
  const fr=a.fr,t=(en:string,f:string)=>fr?f:en
  const current=a.item,group=a.activeFolder
  const table=writingTable(page,l)
  const grid=table&&(!group||table.folder===group)?table:undefined
  const locked=group?a.layerTools.groupLocked(group):!!l?.locked
  const blocked=locked||l?.hidden||source
  const name=group?a.group?.layer.folderName:!l?'':l.kind==='text'?label(l):l.name
  const design=<button type="button" className="sv-edit-mode" onClick={x.canvas}>
    {t('Edit in Design','Modifier dans Création')}<ChevronRight/></button>
  if(!group&&(!current||!l))return <button type="button" className="sv-add-block" onClick={add}>
    <LetterText/>{t('Add a paragraph','Ajouter un paragraphe')}</button>
  const lock=locked?t('Unlock selection','Déverrouiller la sélection'):t('Lock selection','Verrouiller la sélection')
  const visibility=l?.hidden?t('Show selection','Afficher la sélection'):t('Hide selection','Masquer la sélection')
  const remove=t('Remove selection','Supprimer la sélection')
  const duplicate=t('Duplicate selection','Dupliquer la sélection')
  const toolbar=grid&&!group?<div className="sv-draft-selection">
    <strong>{name}</strong>
    <button type="button" title={t('Select table','Sélectionner le tableau')} aria-label={t('Select table','Sélectionner le tableau')}
      onClick={()=>a.selectGroup(l!.id,grid.folder)}><Table2/></button>
  </div>:<div className="sv-draft-selection">
    <strong title={name}>{name||t('Group','Groupe')}</strong>
    <button type="button" data-access="layer.lock" title={lock} aria-label={lock} disabled={!l}
      onClick={()=>group?a.layerTools.toggleLock(group):a.patch({locked:!locked})}>
      {locked?<LockKeyhole/>:<LockKeyholeOpen/>}</button>
    <button type="button" data-access="layer.visibility" title={visibility} aria-label={visibility} disabled={!l||locked}
      onClick={()=>group?a.layerTools.toggleVisibility(group):a.patch({hidden:!l?.hidden})}>
      {l?.hidden?<EyeOff/>:<Eye/>}</button>
    <button type="button" title={duplicate} aria-label={duplicate} disabled={!l} onClick={a.duplicate}><CopyPlus/></button>
    <button type="button" title={remove} aria-label={remove} disabled={locked}
      onClick={()=>group?a.layerTools.deleteGroup(group):a.remove()}><Trash2/></button>
  </div>
  if(group&&!grid)return <>{toolbar}
    <InspectorFold icon={Group} title={t('Group','Groupe')} summary={name}>
      <button className="sv-edit-mode" type="button" disabled={locked||!l} data-access="layer.ungroup" onClick={()=>a.layerTools.dissolve(group)}>
        {t('Ungroup','Dissocier')}</button>
      {design}
    </InspectorFold>
  </>
  if(!l||!current)return null
  function applyStyle(kind:ParagraphKind) {
    if(blocked||!l)return
    const previous=paragraphKinds.find(k=>l.name&&labels[k].includes(l.name))
    const patch=styleBlock(page,l,x.p.locale,kind,labels[kind][+fr],previous)
    if(!patch)return x.notify(t('Shorten the block or simplify the formatting.','Raccourcissez le bloc ou simplifiez la mise en forme.'))
    change(patch)
    setRange([0,0])
  }
  const layerName=<label data-access="layer.name">{t('Layer name','Nom du calque')}
    <input type="text" maxLength={60} value={l.name??''} disabled={locked}
      onChange={e=>a.patch({name:e.target.value||undefined})}/>
  </label>
  const opacity=<label data-access="layer.opacity">{t('Opacity','Opacité')} · {Math.round((l.opacity??1)*100)}%
    <input type="range" min="0" max="100" disabled={locked} value={Math.round((l.opacity??1)*100)}
      onChange={e=>a.patch({opacity:Number(e.target.value)/100})}/></label>
  if(l.kind==='image')return <>{toolbar}
    <InspectorFold title="Image" icon={Image} summary={l.photoFit==='fit'?t('Fit','Ajuster'):t('Fill','Remplir')}>
      {layerName}
      <fieldset className="sv-draft-photo" disabled={locked}>
        <PhotoSource a={a} replace={()=>x.media(photo=>a.patch({photo}),'Layer')}
          online={()=>x.onlineImage(photo=>a.patch({photo}),'Layer')}/>
        <label>{t('Image fit','Cadrage')}<select data-access="layer.photoFit" value={l.photoFit??'fill'}
          onChange={e=>a.patch({photoFit:e.target.value as Layer['photoFit']})}>
          <option value="fit">{t('Fit','Ajuster')}</option>
          <option value="fill">{t('Fill','Remplir')}</option>
        </select></label>
        {opacity}
      </fieldset>
      {design}
    </InspectorFold>
  </>
  if(l.kind!=='text')return <>{toolbar}
    <InspectorFold title={t('Object','Objet')} icon={Shapes} summary={l.name}>
      {layerName}{opacity}
      {l.kind==='brand'?<button type="button" onClick={()=>x.openTool('Brand')}>{t('Brand settings','Réglages de marque')}</button>:
        <label>{t('Colour','Couleur')}<input data-access="layer.ink" type="color" value={l.ink??current.ink} disabled={locked} onChange={e=>a.patch({ink:e.target.value})}/></label>}
      {design}
    </InspectorFold>
  </>
  const cell=grid&&<InspectorFold icon={Table2} title={labels.table[+fr]} summary={grid.cells.length+' × '+grid.cells[0].length}>
    <WritingTable setRange={setRange} page={page} format={x.p.format} selected={l} fr={fr} change={change} select={a.selectMember} notify={x.notify}/>
  </InspectorFold>
  if(group)return <>{toolbar}{cell}</>
  return <>
    {toolbar}
    {cell}
    {!grid&&<InspectorFold icon={LetterText} title={t('Text block','Bloc de texte')} summary={label(l)}>
      {layerName}
      <label>{t('Apply style','Appliquer un style')}
        <select data-access="layer.paragraphStyle" disabled={blocked} value="" onChange={e=>applyStyle(e.target.value as ParagraphKind)}>
          <option value="" disabled>{t('Choose a style','Choisir un style')}</option>
          {paragraphKinds.map(k=><option data-access={'block.'+k} key={k} value={k}>{labels[k][+fr]}</option>)}
        </select>
      </label>
      {opacity}
    </InspectorFold>}
    {!blocked&&<InspectorFold icon={Baseline} title={t('Character styles','Styles de caractères')}
      summary={range?t('Selection','Sélection'):t('Whole text','Texte entier')}>
      <LetterTools fr={fr} selection={range} style={style} ink={current.ink} apply={emphasize} convert={casing}/>
    </InspectorFold>}
    <InspectorFold title={t('Text formatting','Mise en forme')} icon={Type} summary={label(l)}>
      <fieldset data-access="layer.font" className="sv-font" disabled={blocked}>
        <label>{t('Typeface','Police')}
          <FontPicker compact fr={fr} label={t('Typeface','Police')} value={style.typeface??l.face??current.face}
            onChange={typeface=>emphasize({typeface})}/>
        </label>
      </fieldset>
      {!blocked&&<div className="sv-metrics">
        <div data-access="layer.size"><small>{t('Font size','Corps')}</small>
          <Num text={t('Layer size','Corps du calque')} min={8} max={400} caption="Aa" unit="px" value={current.nominal} change={size=>a.patch({size})}/></div>
        <div data-access="layer.leading"><small>{t('Line height','Interligne')}</small>
          <Num text={t('Layer line height','Interligne du calque')} min={80} max={250} caption={<MoveVertical/>} unit="%" value={current.leading*100} change={n=>a.patch({leading:n/100})}/></div>
      </div>}
      <div className="sv-align">
        {([['left',AlignLeft,t('Align left','Aligner à gauche')],['center',AlignCenter,t('Centre','Centrer')],['right',AlignRight,t('Align right','Aligner à droite')]] as const).map(([align,Icon,text])=>
          <button type="button" data-access="layer.align" key={align} disabled={blocked} aria-label={text} title={text} aria-pressed={current.align===align} onClick={()=>a.patch({align})}><Icon/></button>)}
        <label>{t('Ink','Encre')}<input data-access="layer.ink" type="color" disabled={blocked} value={style.ink??current.ink} onChange={e=>emphasize({ink:e.target.value})}/></label>
      </div>
      {blocked?<button className="sv-edit-mode" type="button" data-access={locked?'layer.lock':l.hidden?'layer.visibility':undefined} onClick={()=>locked?a.patch({locked:false}):l.hidden?a.patch({hidden:false}):returnToPage()}>
        {locked?lock:l.hidden?visibility:t('Return to page formatting','Revenir à la mise en forme')}
      </button>:range&&<small>{t('Typeface and ink apply to the selection. Size, spacing and alignment affect the layer.','Police et couleur pour la sélection. Corps, interligne et alignement pour le calque.')}</small>}
    </InspectorFold>
  </>
}
