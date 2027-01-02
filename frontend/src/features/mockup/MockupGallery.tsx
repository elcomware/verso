import { useMemo, useState } from 'react'
import { Preview } from '../rendering/Preview'
import { createMockupExample, mockupExamples, type MockupExampleKind } from './examples'
import { ArrowUpRight, AppWindow, Monitor, Smartphone, SquareDashed } from 'lucide-react'
import { GalleryBar } from '../creation/CreationModes'
import { mockupPresets, type MockupKind } from './model'
import './mockupGallery.css'

const icons = {website:AppWindow,desktop:Monitor,mobile:Smartphone,free:SquareDashed}
const order:MockupKind[]=['website','desktop','mobile','free']

export function MockupGallery({fr,open,copy}:{fr:boolean;open:(kind:MockupKind)=>void;copy:(kind:MockupExampleKind)=>Promise<void>}) {
  const locale=fr?'fr':'en'
  const examples=useMemo(()=>mockupExamples.map(meta=>({meta,doc:createMockupExample(meta.kind,locale)})),[locale])
  const [busy,setBusy]=useState(false)
  async function select(kind:MockupExampleKind){
    if(busy)return
    setBusy(true)
    try { await copy(kind) } finally { setBusy(false) }
  }
  return <section className="mockup-gallery sh-templates" aria-label={fr?'Maquettes':'Mockups'}>
    <GalleryBar title={fr?'Exemples modifiables':'Editable examples'}/>
    <p>{fr?'Deux écrans reliés, créés avec des calques natifs. Une copie vous appartient.':'Two linked screens made with native layers. Start with your own editable copy.'}</p>
    <div className="mockup-examples">
      {examples.map(({meta,doc})=><button type="button" disabled={busy} key={meta.kind}
        data-mockup-example={meta.kind} data-access="tool.templates" onClick={()=>void select(meta.kind)}>
        <span className="mockup-example-art"><Preview p={doc.pages[0]} format={doc.format} lang={locale} scale={.42} still/></span>
        <span className="mockup-preset-name"><strong>{fr?meta.fr:meta.title}</strong><ArrowUpRight size={16} aria-hidden="true"/></span>
        <small>{fr?meta.descriptionFr:meta.description}</small>
        <span className="mockup-example-action">{fr?'Utiliser une copie':'Use a copy'}</span>
      </button>)}
    </div>
    <GalleryBar title={fr?'Canevas vierges':'Blank canvases'}/>
    <p>{fr?'Créez une maquette vierge et modifiable, puis ajoutez vos pages et vos liens.':'Start a blank, editable mockup, then add your pages and links.'}</p>
    <div className="mockup-presets">
      {order.map(kind=>{
        const [format,en,french]=mockupPresets[kind]
        const Icon=icons[kind]
        const [width,height]=format.slice('custom-'.length).split('x')
        const title=fr?french:en
        return <button type="button" key={kind} data-mockup-preset={kind} data-access="create.mockup"
          aria-label={title} aria-describedby={'mockup-size-'+kind} onClick={()=>open(kind)}>
          <span className="mockup-preset-art" aria-hidden="true"><span style={{aspectRatio:width+'/'+height}}><Icon size={26}/></span></span>
          <span className="mockup-preset-name"><strong>{title}</strong><ArrowUpRight size={16} aria-hidden="true"/></span>
          <small id={'mockup-size-'+kind}>{width} × {height} px</small>
        </button>
      })}
    </div>
  </section>
}
