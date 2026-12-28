import { lazy, Suspense, useState } from 'react'
import { Columns2, Columns3, GalleryVerticalEnd, ImagePlus, LayoutPanelLeft, List, PanelTop, Rows3 } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { Page, Format } from '../projects/model'
import { stack, type Layer } from '../layers/layers'
import { blockLayers, containerChild, type InsertKind, type LayoutOptions } from './insertLayouts'
import type { LayerGroup } from '../layers/layerGroupGeometry'
import './insertBlocks.css'

const Elements = lazy(() => import('../layers/elements/ElementPicker'))

type Props = {
  page: Page
  format: Format
  media: (pick:(url:string)=>void)=>void
  group?: LayerGroup
  insert: (add:Layer[], label:string, target?:Layer)=>void
}
const types = [
  ['headline','Headline','Grand titre'], ['subhead','Subheading','Sous-titre'],
  ['paragraph','Paragraph','Paragraphe'], ['kicker','Overline','Surtitre'],
  ['serif','Editorial','Éditorial'], ['signature','Signature','Signature'],
] as const
const layouts = [
  ['briefing',LayoutPanelLeft,'Photo & list','Photo et liste'],
  ['columns',Columns2,'Two columns','Deux colonnes'],
  ['three',Columns3,'Three columns','Trois colonnes'],
  ['article',Rows3,'News brief','Brève'],
  ['reading',GalleryVerticalEnd,'Reading card','Fiche de lecture'],
  ['list',List,'Numbered list','Liste numérotée'],
  ['aside',LayoutPanelLeft,'Image beside text','Image et texte'],
  ['feature',PanelTop,'Image above text','Image et légende'],
] as const

export function InsertBlocks({page, format, group, media, insert}:Props) {
  const {fr,enabled}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [options, set] = useState<LayoutOptions>({})
  const [elementsOpen, setElementsOpen] = useState(false)
  const room = 64 - stack(page).length
  const sizes: Record<string, number> = {
    briefing: 14, columns: 1 + (options.rows ?? 1) * 4, three: 1 + (options.rows ?? 1) * 6,
    article: 7, reading: 5, list: 9, aside: 5, feature: 5,
  }
  const locked = !!group?.locked
  function place(kind:InsertKind, label:string) {
    const add=(photo?:string)=>insert(blockLayers(kind,page,format,photo,{...options,fr}),label)
    if(kind==='aside'||kind==='feature'||kind==='briefing') media(add)
    else add()
  }
  if(!enabled('tool.graphics')) return null
  return <div className="ss-blocks">
    <details className="ss-elements" onToggle={e => setElementsOpen(e.currentTarget.open)}>
      <summary>{t('Elements', 'Éléments')}</summary>
      {elementsOpen && <Suspense fallback={<small>{t('Loading…', 'Chargement…')}</small>}>
        <Elements key={page.id} page={page} format={format} fr={fr} disabled={locked || room < 1} insert={insert}/>
      </Suspense>}
    </details>
    {group && <section className="ss-block-member">
      <h3>{t('Add to','Ajouter à')} · {group.layer.folderName}</h3>
      <div>
        <button type="button" disabled={locked || !room}
          onClick={()=>insert([containerChild(group,format,page)],'',group.layer)}>
          Aa　{t('Text','Texte')}
        </button>
        <button type="button" disabled={locked || !room} onClick={()=>media(src =>
          insert([containerChild(group,format,page,src)],'',group.layer))}>
          <ImagePlus size={16}/> Image
        </button>
      </div>
    </section>}
    <section>
      <h3>{t('Text styles','Styles de texte')}</h3>
      <div className="ss-block-type">
        {types.map(([kind,en,french])=><button key={kind} type="button" data-sample={kind} disabled={locked || !room}
          onClick={()=>place(kind,t(en,french))}>{t(en,french)}</button>)}
      </div>
    </section>
    <section>
      <h3>{t('Containers & grids','Conteneurs et grilles')}</h3>
      <details className="ss-block-options">
        <summary>{t('Grid & list settings','Options des grilles et listes')}</summary>
        <label>{t('Grid rows','Lignes')}
          <select value={options.rows ?? 1} onChange={e=>set({...options, rows:Number(e.target.value) as LayoutOptions['rows']})}>
            {[1,2,3].map(n=><option key={n}>{n}</option>)}
          </select>
        </label>
        <label>{t('Two columns','Deux colonnes')}
          <select value={options.firstWidth ?? 50} onChange={e=>set({...options, firstWidth:Number(e.target.value) as LayoutOptions['firstWidth']})}>
            {[40,50,60].map(n=><option key={n} value={n}>{n} / {100-n}</option>)}
          </select>
        </label>
        <label>{t('Gap','Écart')}
          <select value={options.gap ?? 32} onChange={e=>set({...options,gap:Number(e.target.value)})}>
            {[12,24,32,48].map(n=><option key={n} value={n}>{n} px</option>)}
          </select>
        </label>
        <label>{t('Padding','Marge')}
          <select value={options.padding ?? 38} onChange={e=>set({...options,padding:Number(e.target.value)})}>
            {[20,30,38,52].map(n=><option key={n} value={n}>{n} px</option>)}
          </select>
        </label>
        <label>{t('Alignment','Alignement')}
          <select value={options.align ?? 'left'} onChange={e=>set({...options,align:e.target.value as Layer['align']})}>
            <option value="left">{t('Left','Gauche')}</option><option value="center">{t('Center','Centré')}</option>
            <option value="right">{t('Right','Droite')}</option>
          </select>
        </label>
        <label>{t('List style','Style de liste')}
          <select value={options.marker ?? 'number'} onChange={e=>set({...options,marker:e.target.value as LayoutOptions['marker']})}>
            <option value="number">01, 02, 03</option><option value="letter">A, B, C</option>
            <option value="bullet">{t('Bullets','Puces')}</option>
          </select>
        </label>
      </details>
      {layouts.map(([key,Icon,en,french])=><button type="button" key={key} disabled={locked || room < sizes[key]} onClick={()=>place(key,t(en,french))}>
        <Icon size={17}/>{t(en,french)}{room < sizes[key] && <small>{sizes[key]} {t("layers","calques")}</small>}
      </button>)}
    </section>
  </div>
}
