import { Columns2, Columns3, GalleryVerticalEnd, ImagePlus, LayoutPanelLeft, List, PanelTop, Rows3 } from 'lucide-react'
import { usePolicy } from '../Policy'
import type { Page, Format } from '../model'
import type { Layer } from '../layers'
import { blockLayers, containerChild, type InsertKind } from './insertLayouts'
import type { LayerGroup } from '../layerGroupGeometry'
import './insertBlocks.css'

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
  function place(kind:InsertKind, label:string) {
    const add=(photo?:string)=>insert(blockLayers(kind,page,format,photo),label)
    if(kind==='aside'||kind==='feature') media(add)
    else add()
  }
  if(!enabled('tool.graphics')) return null
  return <div className="ss-blocks">
    {group && <section className="ss-block-member">
      <h3>{t('Add to','Ajouter à')} · {group.layer.folderName}</h3>
      <div>
        <button type="button" disabled={group.locked}
          onClick={()=>insert([containerChild(group,format,page)],'',group.layer)}>
          Aa　{t('Text','Texte')}
        </button>
        <button type="button" disabled={group.locked} onClick={()=>media(src =>
          insert([containerChild(group,format,page,src)],'',group.layer))}>
          <ImagePlus size={16}/> Image
        </button>
      </div>
    </section>}
    <section>
      <h3>{t('Text styles','Styles de texte')}</h3>
      <div className="ss-block-type">
        {types.map(([kind,en,french])=><button key={kind} type="button" data-sample={kind}
          onClick={()=>place(kind,t(en,french))}>{t(en,french)}</button>)}
      </div>
    </section>
    <section>
      <h3>{t('Containers & grids','Conteneurs et grilles')}</h3>
      {layouts.map(([key,Icon,en,french])=><button type="button" key={key} onClick={()=>place(key,t(en,french))}>
        <Icon size={17}/>{t(en,french)}
      </button>)}
    </section>
  </div>
}
