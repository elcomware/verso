import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Trash2, FileMinus2, ZoomIn, ZoomOut, Undo2, Redo2, Palette, Settings2, Barcode, BookOpen, LayoutGrid, Move, Type, ImageIcon } from 'lucide-react'
import { bookCoverSVG, coverSize, makeBookCover, type BookCover, type CoverPaper } from './bookCover.ts'
import { PreviewOutline, type OutlineItem } from './PreviewOutline'
import { availableParts, partNames, CoverParts, CoverISBN } from './CoverParts'
import { faces, type Piece, type Bounds } from './coverLayout'
import { CoverSurface } from './CoverSurface'
import { AddCoverElement, CoverLayers, coverKinds } from './CoverLayers'
import { maxCoverElements, type CoverElement } from './bookCover'
import { MediaInsert } from './MediaInsert'
import type { Block } from './articleText'
import { activeNumericGesture } from '../../ui/numericGesture'
import { coverNumericCheckpoint } from './coverNumber'
import './bookCover.css'

type Props = {
  blocks: Block[]
  value?: BookCover
  onChange: (next: BookCover | undefined) => void
  title: string
  author: string
  fr: boolean
  openTools:()=>void
  inspector?: HTMLDivElement | null
  outline?: HTMLDivElement | null
  paper?: CoverPaper
}
type TextKey = 'title' | 'subtitle' | 'byline' | 'spineTitle' | 'publisher' | 'blurb'
type ColourKey = 'front' | 'back' | 'spine' | 'ink' | 'backInk' | 'spineInk' | 'accent'
const styles = ['folio', 'atlas', 'orbit', 'bloom'] as const
const panels = ['design', 'front', 'spine', 'back'] as const

// Use the same encoded source in the preview and style thumbnails. No external assets.
function picture(c:BookCover, title:string, author:string, paper:CoverPaper, face:'front'|'back'|'spread') {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(bookCoverSVG(c, title, author, paper, face))
}

export function BookCoverEditor({blocks,openTools,inspector,outline,value, onChange, title, author, fr, paper='A4'}: Props) {
  const [panel, setPanel] = useState<typeof panels[number]>('design')
  const [selected,select]=useState(-1)
  const [editingPhoto,stage]=useState(false)
  const [editingBackground,background]=useState(false)
  const [current,setCurrent]=useState<Piece>()
  const [past,undo]=useState<(BookCover|undefined)[]>([])
  const [future,redo]=useState<(BookCover|undefined)[]>([])
  const lastNumeric=useRef<symbol|undefined>(undefined)
  const [focus, setFocus] = useState(false)
  const [removing, setRemoving] = useState(false)
  const t = (en:string, french:string) => fr ? french : en
  const c = value ?? makeBookCover()
  const all=c.elements||[]
  const active=all[selected]
  const target=panel==='design'?'front':panel
  const size = coverSize(paper,c.spineMM)
  const labels = {
    folio:'Folio', atlas:'Atlas', orbit:t('Orbit','Orbite'), bloom:t('Bloom','Flore'),
    design:t('Style','Style'), front:t('Front','Avant'), spine:t('Spine','Dos'), back:t('Back','Arrière'),
  }
  const thumbnails = useMemo(() => styles.map(key =>
    picture(makeBookCover(key), key[0].toUpperCase()+key.slice(1), '', paper, 'front')), [paper])
  const face = focus && (panel==='front'||panel==='back') ? panel : 'spread'
  const preview = useMemo(()=>picture(c,title,author,paper,face),[value,title,author,paper,face])
  const save = (next:BookCover|undefined) => {
    setRemoving(false)
    const checkpoint=coverNumericCheckpoint(lastNumeric.current,activeNumericGesture())
    if(checkpoint.save)undo(list=>[...list.slice(-23),value])
    lastNumeric.current=checkpoint.group
    redo([])
    onChange(next)
  }
  const history=(reverse=false)=>{
    const from=reverse?future:past
    if(!from.length)return
    lastNumeric.current=undefined
    if(reverse){redo(from.slice(0,-1));undo([...past,value])}
    else{undo(from.slice(0,-1));redo([...future,value])}
    setRemoving(false);select(-1);setCurrent(undefined);setFocus(false)
    onChange(from.at(-1))
  }
  const patch = (changes:Partial<BookCover>) => save({...c,...changes})
  const side=(key:typeof panels[number])=>{
    select(-1)
    setCurrent(undefined)
    setPanel(key)
    if(key==='design'||key==='spine')setFocus(false)
  }
  const choosePart=(key:Piece)=>{
    select(-1)
    setCurrent(key)
    setPanel(faces[key])
  }
  const placePart=(key:Piece,box?:Bounds)=>{
    choosePart(key)
    const positions={...c.positions}
    if(box)positions[key]=box
    else delete positions[key]
    patch({positions:Object.keys(positions).length?positions:undefined})
  }
  const isbn=(digits?:string)=>{
    if(digits)choosePart('isbn')
    else side('back')
    patch({isbn:digits})
  }
  const choose=(index:number)=>{
    setCurrent(undefined)
    select(index)
    const item=all[index]
    if(item)setPanel(item.panel)
  }
  const change=(i:number,values:Partial<CoverElement>)=>{
    if(!all[i])return
    if(values.panel){setPanel(values.panel);setFocus(false)}
    patch({elements:all.map((item,index)=>index===i?{...item,...values}:item)})
  }
  const editProperties=(selector:string)=>{
    openTools()
    requestAnimationFrame(()=>{
      const field=inspector?.querySelector<HTMLElement>(selector)
      if(!field)return
      revealSetting(field)
      field.focus({preventScroll:true})
      if(field instanceof HTMLTextAreaElement)field.select()
      field.closest('details')?.scrollIntoView({block:'nearest'})
    })
  }
  const editElement=()=>editProperties('.bc-element-settings textarea, .bc-element-settings select')
  const editStyle=()=>{
    side('design')
    editProperties(value ? '.bc-styles button[aria-pressed=true]' : '.bc-styles button')
  }
  const add=(el:CoverElement)=>{
    if(all.length>=maxCoverElements)return
    setCurrent(undefined)
    select(all.length)
    setPanel(el.panel)
    patch({elements:[...all,el]})
    if(matchMedia('(min-width:1101px)').matches)editElement()
  }
  const remove=(i:number)=>{
    select(-1)
    patch({elements:all.filter((_,n)=>n!==i)})
  }
  const move=(i:number,to:number)=>{
    const next=[...all]
    const [item]=next.splice(i,1)
    next.splice(to,0,item)
    patch({elements:next})
    select(to)
  }
  const apply = (id:BookCover['template']) => {
    const style = makeBookCover(id)
    patch({...style, positions:undefined, title:c.title, byline:c.byline, subtitle:c.subtitle, blurb:c.blurb,
      spineTitle:c.spineTitle, publisher:c.publisher, spineMM:c.spineMM, frontPhoto:undefined,frontPhotoShade:undefined})
  }
  const update = (key:TextKey,text:string) => {
      const clean = text.replace(/\p{Cc}/gu,ch => ch === '\n' && key === 'blurb' ? ch : '')
      patch({[key]:Array.from(clean).slice(0,key==='blurb'?800:160).join('')})
    }
  const field = (key:TextKey, label:string, fallback='') => {
    return <label className="bc-field">
      <span>{label}</span>
      {key === 'blurb'
        ? <textarea rows={5} value={c.blurb} onChange={e=>update(key,e.target.value)}/>
        : <input type="text" value={c[key]} placeholder={fallback} onChange={e=>update(key,e.target.value)}/>}
    </label>
  }
  const colour = (key:ColourKey,label:string) => <label className="bc-colour">
    <input type="color" value={c[key]} aria-label={label} onChange={e=>patch({[key]:e.target.value})}/>
    <span>{label}<small>{c[key].toUpperCase()}</small></span>
  </label>
  const options = (key:'align'|'font'|'graphic',label:string,items:Record<string,string>) =>
    <label className="bc-field"><span>{label}</span>
      <select value={c[key]} onChange={e=>patch({[key]:e.target.value})}>
        {Object.entries(items).map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  const colourLabels = [t('Paper','Fond'),t('Text','Texte')]
  return <section className="book-cover" aria-label={t('Cover design','Création de la couverture')}>
    {editingBackground&&<MediaInsert mode="cover" fr={fr} blocks={blocks} position={1}
      initial={{kind:'image',src:c.frontPhoto,alt:'',text:'',id:'front-background'}}
      insert={b=>{if(b.src){patch({frontPhoto:b.src,frontPhotoShade:c.frontPhotoShade??25});background(false)}}}
      close={()=>background(false)}/>}
    {editingPhoto&&active?.kind==='photo'&&<MediaInsert mode="cover" fr={fr} blocks={blocks} position={selected+1}
      initial={{kind:'image',src:active.src,alt:active.text,text:'',id:'cover-'+selected}}
      insert={b=>{
        change(selected,{src:b.src,text:[b.alt?.trim(),b.caption?.trim()].filter(Boolean).join(' · ')})
        stage(false)
      }} close={()=>stage(false)}/>}
    {outline&&createPortal(<PreviewOutline fr={fr} label={t('Cover faces','Faces')} pages={
      (['front','spine','back'] as const).map(face=>({
        name:labels[face],selected:face===target,choose:()=>{side(face);openTools()},
        items:[
          ...availableParts(c,c.byline||author,face).map<OutlineItem>(k=>({
            name:partNames(fr)[k]+(k==='isbn'?' · ISBN':''),kind:k==='graphic'?'image':k.endsWith('Rule')?'divider':'paragraph',selected:k===current,choose:()=>{choosePart(k);editProperties('.bc-parts select')},
          })),
          ...all.flatMap<OutlineItem>((el,i)=>el.panel!==face?[]:[{
            name:(i+1)+' · '+(el.text.trim()||coverKinds(fr)[el.kind]),kind:el.kind==='photo'?'image':'paragraph',selected:i===selected,choose:()=>{choose(i);editElement()},
          }]),
        ],
      }))
    }/>,outline)}
    <div className="bc-work">
      <div className="bc-proof">
        <div className="bc-strip" role="group" aria-label={t('Book cover','Couverture du livre')}>
          <label className="bc-where">
            <small>{t('Add to','Ajouter sur')}</small>
            <select aria-label={t('Add to cover face','Ajouter sur la face')} value={target}
              title={t('Choose the cover face for new objects','Choisir la face des nouveaux objets')}
              onChange={e=>side(e.target.value as typeof target)}>
              {(['front','spine','back'] as const).map(part=><option key={part} value={part}>{labels[part]}</option>)}
            </select>
          </label>
          <AddCoverElement cover={c} face={target} fr={fr} add={add}/>
          <button data-access="action.articles.isbn_and_barcode" type="button" className="bc-edit" aria-label={t('ISBN and barcode','ISBN et code-barres')}
            title={t('ISBN and barcode','ISBN et code-barres')} onClick={()=>{
              side('back')
              if(c.isbn)setCurrent('isbn')
              editProperties('.bc-isbn input')
            }}><Barcode size={15}/>ISBN</button>
          <button data-access="action.articles.edit_cover_style" type="button" className="bc-edit" aria-label={t('Edit cover style','Modifier le style')} onClick={editStyle}>
            <Palette size={15}/>{t('Style','Style')}</button>
          {active&&<button data-access="action.articles.edit_element" type="button" className="bc-edit" aria-label={t('Edit element','Modifier l’élément')} title={t('Edit element','Modifier l’élément')} onClick={editElement}>
            <Settings2 size={15}/>{t('Edit element','Modifier l’élément')}</button>}
          {active?.kind==='photo'&&<button type="button" className="bc-edit" onClick={()=>stage(true)}>
            {t('Replace image','Remplacer l’image')}</button>}
          <div className="bc-history">
            <button type="button" aria-label={t('Undo cover edit','Annuler la modification')} title={t('Undo cover edit','Annuler la modification')} disabled={!past.length} onClick={()=>history()}><Undo2 size={16}/></button>
            <button type="button" aria-label={t('Redo cover edit','Rétablir la modification')} title={t('Redo cover edit','Rétablir la modification')} disabled={!future.length} onClick={()=>history(true)}><Redo2 size={16}/></button>
            {active&&<button type="button" onClick={()=>remove(selected)}
              aria-label={t('Delete element','Supprimer l’élément')} title={t('Delete element','Supprimer l’élément')}>
              <Trash2 size={15}/></button>}
          </div>
          {!value ? <button data-access="action.articles.add_cover" type="button" className="bc-primary" onClick={()=>save(c)}>
            <Plus size={15}/>{t('Add cover','Ajouter la couverture')}
          </button> : !removing ?
            <button type="button" className="bc-remove" onClick={()=>setRemoving(true)}
              aria-label={t('Remove cover','Retirer la couverture')} title={t('Remove cover','Retirer la couverture')}>
              <FileMinus2 size={15}/><span>{t('Remove cover','Retirer la couverture')}</span>
            </button> : <div className="bc-confirm">
              <button type="button" onClick={()=>setRemoving(false)}>{t('Cancel','Annuler')}</button>
              <button type="button" className="bc-primary" onClick={()=>{
                setRemoving(false)
                setFocus(false)
                setPanel('design')
                select(-1);save(undefined)
              }}>{t('Confirm removal','Confirmer le retrait')}</button>
            </div>}
        </div>
        <CoverSurface c={c} paper={paper} face={face} preview={preview} title={title} author={author} fr={fr}
          alt={face==='spread'?t('Back cover, spine and front cover','Quatrième de couverture, dos et première de couverture'):labels[face]}
          current={current} choose={choosePart} set={placePart}
          onPanel={side} onEdit={update} selected={selected} onChange={change} onRemove={remove}
          onSelect={choose} onStyle={()=>{side('design');editProperties('.bc-cover-style select')}}/>
        <div className="bc-caption">
          <span>{paper} · {face==='spread'?size.width:size.trim} × {size.height} mm</span>
          <small className="bc-guide">{t('Use arrow keys for precise moves. Double-click added text to edit.',
            'Utilisez les flèches pour ajuster. Double-cliquez sur un texte ajouté pour le modifier.')}</small>
          <button type="button" onClick={()=>{if(panel==='design'||panel==='spine')side('front');setFocus(!focus)}}>
            {face!=='spread'?<ZoomOut size={15}/>:<ZoomIn size={15}/>}
            {face!=='spread'?t('Full spread','Vue complète'):t('Enlarge','Agrandir')}
          </button>
        </div>
        {!value&&<small>{t('Choose a style or add an element to include this cover in your book.',
          'Choisissez un modèle ou ajoutez un élément pour inclure cette couverture.')}</small>}
      </div>
      {inspector&&createPortal(<div className="book-cover wr-cover-panel">
      <div className="bc-controls">
        <div role="status" aria-label={t('Cover inspector selection','Sélection de l’inspecteur de couverture')} className="bc-inspector-selection">
          <small>{t('Editing','Modification')}</small>
          <strong>{labels[panel]}</strong>
        </div>
        {all.length>0&&<CoverLayers all={all} i={selected} fr={fr} select={choose} update={change} move={move}/>}
        {!active&&(panel==='design'||panel==='front')&&<InspectorFold className="bc-photo-background" icon={ImageIcon} title={t('Front background','Fond de couverture')} summary={c.frontPhoto?t('Full bleed','Plein cadre'):t('Template','Modèle')}>
          {c.frontPhoto&&<img className="bc-background-preview" src={c.frontPhoto} alt={t('Front background photo','Photo de couverture')}/>}
          <div className="bc-row">
            <button type="button" onClick={()=>background(true)}>{c.frontPhoto?t('Replace background','Remplacer le fond'):t('Choose full-bleed photo','Choisir une photo plein cadre')}</button>
            {c.frontPhoto&&<button type="button" onClick={()=>patch({frontPhoto:undefined,frontPhotoShade:undefined})}>{t('Remove background','Retirer le fond')}</button>}
          </div>
          {c.frontPhoto&&<label className="bc-field"><span>{t('Photo shading','Assombrissement')} · {c.frontPhotoShade??25}%</span>
            <input type="range" min={0} max={70} value={c.frontPhotoShade??25} onChange={e=>patch({frontPhotoShade:e.target.valueAsNumber})}/>
          </label>}
          <small>{t('The photo fills the front trim behind the actual editable title and byline.','La photo remplit le recto sous le titre et la signature modifiables.')}</small>
        </InspectorFold>}
        {!active&&panel==='design'&&<>
          <InspectorFold icon={LayoutGrid} title={t('Cover templates','Modèles de couverture')} summary={labels[c.template]}>
            <div className="bc-template-picker">
              <div className="bc-styles" role="group" aria-label={t('Cover templates','Modèles de couverture')}>
                {styles.map((id,i)=><button key={id} type="button" aria-pressed={value?.template===id}
                  onClick={()=>apply(id)}>
                  <img alt="" src={thumbnails[i]}/><span>{labels[id]}</span>
                </button>)}
              </div>
              <small>{t('Applying a template resets positions for its built-in parts.','Le modèle rétablit la position de ses éléments.')}</small>
            </div>
          </InspectorFold>
          <InspectorFold className="bc-cover-style" icon={Palette} title={t('Cover style','Style de couverture')} summary={c.scale+'%'}>
            {options('graphic',t('Illustration','Illustration'),{
              arch:t('Arch','Arche'), mountains:t('Mountains','Montagnes'), orbits:t('Orbits','Orbites'),
              botanical:t('Botanical','Fleur'),none:t('None','Aucune')})}
            <div className="bc-row">
              {options('font',t('Typeface','Police'),{
                serif:t('Serif','Avec empattements'),sans:t('Sans serif','Sans empattements'),mono:t('Mono','Chasse fixe')})}
              {options('align',t('Alignment','Alignement'),{
                left:t('Left','Gauche'),center:t('Centre','Centré'),right:t('Right','Droite')})}
            </div>
            <label className="bc-field"><span>{t('Title size','Taille du titre')} · {c.scale}%</span>
              <input type="range" min={60} max={140} step={1} value={c.scale}
                onChange={e=>patch({scale:e.target.valueAsNumber})}/>
            </label>
            {colour('accent',t('Accent','Accent'))}
          </InspectorFold>
        </>}
        {!active&&panel==='front'&&<>
          <InspectorFold icon={Type} title={t('Front text','Texte avant')}>
            {field('title',t('Cover title','Titre de couverture'),title)}
            {field('subtitle',t('Subtitle','Sous-titre'))}
            {field('byline',t('Byline','Signature'),author)}
            <small>{t('Leave title and byline empty to follow the book title and author.',
              'Laissez le titre et la signature vides pour reprendre le titre et l’auteur du livre.')}</small>
          </InspectorFold>
        </>}
        {!active&&panel==='spine'&&<>
          <InspectorFold icon={BookOpen} title={t('Spine settings','Réglages du dos')} summary={c.spineMM+' mm'}>
            {field('spineTitle',t('Spine title','Titre au dos'),c.title.trim()||title)}
            <label className="bc-field"><span>{t('Spine width','Largeur du dos')} · {c.spineMM} mm</span>
              <input type="range" min={4} max={60} step={1} value={c.spineMM}
                onChange={e=>patch({spineMM:e.target.valueAsNumber})}/>
            </label>
            <small>{t('Match the spine width to the binding.','Adaptez la largeur du dos à la reliure.')}</small>
          </InspectorFold>
        </>}
        {!active&&panel==='back'&&<>
          <InspectorFold icon={Barcode} title={t('Barcode settings','Code-barres')} summary={c.isbn}>
            <CoverISBN key={c.isbn||'new'} value={c.isbn} fr={fr} save={isbn}/>
          </InspectorFold>
          <InspectorFold icon={Type} title={t('Back text','Texte arrière')}>
            {field('blurb',t('Back cover text','Texte de quatrième de couverture'))}
            {field('publisher',t('Publisher','Maison d’édition'),c.byline.trim()||author)}
          </InspectorFold>
        </>}
        {!active&&panel!=='design'&&<>
          <InspectorFold icon={Palette} title={t('Cover colours','Couleurs')} summary={labels[panel]}>
            <div className="bc-row">
              {colour(panel,colourLabels[0])}
              {colour(panel==='front'?'ink':panel==='back'?'backInk':'spineInk',colourLabels[1])}
            </div>
          </InspectorFold>
          <InspectorFold icon={Move} title={t('Position & size','Position et taille')}>
            <CoverParts cover={c} author={c.byline||author} fr={fr}
              side={panel} current={current} choose={choosePart} set={placePart}/>
          </InspectorFold>
        </>}
      </div>
      </div>,inspector)}
    </div>
  </section>
}
