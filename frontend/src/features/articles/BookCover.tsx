import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { bookCoverSVG, coverSize, makeBookCover, type BookCover, type CoverPaper } from './bookCover.ts'
import './bookCover.css'

type Props = {
  value?: BookCover
  onChange: (next: BookCover | undefined) => void
  title: string
  author: string
  fr: boolean
  inspector?: HTMLDivElement | null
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

export function BookCoverEditor({inspector,value, onChange, title, author, fr, paper='A4'}: Props) {
  const [panel, setPanel] = useState<typeof panels[number]>('design')
  const [focus, setFocus] = useState(false)
  const [removing, setRemoving] = useState(false)
  const t = (en:string, french:string) => fr ? french : en
  const c = value ?? makeBookCover()
  const size = coverSize(paper,c.spineMM)
  const labels = {
    folio:'Folio', atlas:'Atlas', orbit:t('Orbit','Orbite'), bloom:t('Bloom','Flore'),
    design:t('Style','Style'), front:t('Front','Avant'), spine:t('Spine','Dos'), back:t('Back','Arrière'),
  }
  const thumbnails = useMemo(() => styles.map(key =>
    picture(makeBookCover(key), key[0].toUpperCase()+key.slice(1), '', paper, 'front')), [paper])
  const face = focus && (panel==='front'||panel==='back') ? panel : 'spread'
  const preview = picture(c,title,author,paper,face)
  const patch = (changes:Partial<BookCover>) => {
    setRemoving(false)
    onChange({...c,...changes})
  }
  const apply = (id:BookCover['template']) => {
    const style = makeBookCover(id)
    patch({...style, title:c.title, byline:c.byline, subtitle:c.subtitle, blurb:c.blurb,
      spineTitle:c.spineTitle, publisher:c.publisher, spineMM:c.spineMM})
  }
  const field = (key:TextKey, label:string, fallback='') => {
    const update = (text:string) => {
      const clean = text.replace(/\p{Cc}/gu,ch => ch === '\n' && key === 'blurb' ? ch : '')
      patch({[key]:Array.from(clean).slice(0,key==='blurb'?800:160).join('')})
    }
    return <label className="bc-field">
      <span>{label}</span>
      {key === 'blurb'
        ? <textarea rows={5} value={c.blurb} onChange={e=>update(e.target.value)}/>
        : <input type="text" value={c[key]} placeholder={fallback} onChange={e=>update(e.target.value)}/>}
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
    <div className="bc-heading">
      <strong>{t('Book cover','Couverture du livre')}</strong>
      {!value ? <button type="button" className="bc-primary" onClick={()=>onChange(c)}>
        <Plus size={15}/>{t('Add cover','Ajouter la couverture')}
      </button> : !removing ?
        <button type="button" onClick={()=>setRemoving(true)}>
          <Trash2 size={15}/>{t('Remove cover','Retirer la couverture')}
        </button> : <div className="bc-confirm">
          <button type="button" onClick={()=>setRemoving(false)}>{t('Cancel','Annuler')}</button>
          <button type="button" className="bc-primary" onClick={()=>{
            setRemoving(false)
            setFocus(false)
            setPanel('design')
            onChange(undefined)
          }}>{t('Confirm removal','Confirmer le retrait')}</button>
        </div>}
    </div>
    <div className="bc-styles" role="group" aria-label={t('Cover templates','Modèles de couverture')}>
      {styles.map((id,i)=><button key={id} type="button" aria-pressed={value?.template===id}
        onClick={()=>apply(id)}>
        <img alt="" src={thumbnails[i]}/><span>{labels[id]}</span>
      </button>)}
    </div>
    <div className="bc-work">
      <div className="bc-proof">
        <div className="bc-artboard" data-face={face}>
          <img src={preview} alt={face==='spread' ?
            t('Back cover, spine and front cover','Quatrième de couverture, dos et première de couverture') :
            labels[face]}/>
        </div>
        <div className="bc-caption">
          <span>{paper} · {face==='spread'?size.width:size.trim} × {size.height} mm</span>
          {(panel==='front'||panel==='back')&&<button type="button" onClick={()=>setFocus(!focus)}>
            {focus?<ZoomOut size={15}/>:<ZoomIn size={15}/>}
            {focus?t('Full spread','Vue complète'):t('Enlarge','Agrandir')}
          </button>}
        </div>
        <small>{value ?
          t('Print cover.html from the offline book at actual size. The spine width should match your binding.',
            'Imprimez cover.html du livre hors ligne à taille réelle. Adaptez la largeur du dos à la reliure.') :
          t('Preview only. Add the cover or choose a style to include it in your book.',
            'Aperçu seul. Ajoutez la couverture ou sélectionnez un modèle pour l’inclure dans votre livre.')}</small>
      </div>
      {inspector&&createPortal(<div className="book-cover wr-cover-panel">
      <div className="bc-controls">
        <div className="bc-switch" role="group" aria-label={t('Cover tools','Outils de couverture')}>
          {panels.map(key=><button key={key} type="button" aria-pressed={panel===key}
            onClick={()=>{setPanel(key);setFocus(false)}}>{labels[key]}</button>)}
        </div>
        {panel==='design'&&<>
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
        </>}
        {panel==='front'&&<>
          {field('title',t('Cover title','Titre de couverture'),title)}
          {field('subtitle',t('Subtitle','Sous-titre'))}
          {field('byline',t('Byline','Signature'),author)}
          <small>{t('Leave title and byline empty to follow the book title and author.',
            'Laissez le titre et la signature vides pour reprendre le titre et l’auteur du livre.')}</small>
          <div className="bc-row">{colour('front',colourLabels[0])}{colour('ink',colourLabels[1])}</div>
        </>}
        {panel==='spine'&&<>
          {field('spineTitle',t('Spine title','Titre au dos'),c.title.trim()||title)}
          <label className="bc-field"><span>{t('Spine width','Largeur du dos')} · {c.spineMM} mm</span>
            <input type="range" min={4} max={60} step={1} value={c.spineMM}
              onChange={e=>patch({spineMM:e.target.valueAsNumber})}/>
          </label>
          <div className="bc-row">{colour('spine',colourLabels[0])}{colour('spineInk',colourLabels[1])}</div>
        </>}
        {panel==='back'&&<>
          {field('blurb',t('Back cover text','Texte de quatrième de couverture'))}
          {field('publisher',t('Publisher','Maison d’édition'),c.byline.trim()||author)}
          <div className="bc-row">{colour('back',colourLabels[0])}{colour('backInk',colourLabels[1])}</div>
        </>}
      </div>
      </div>,inspector)}
    </div>
  </section>
}
