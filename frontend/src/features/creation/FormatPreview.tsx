import { Lightbulb, Play, Plus } from 'lucide-react'
import { entries } from '../creative/starterSources'
import ada from '../../../../assets/builtin/animations/2d/art/ada.webp'
import courtyard from '../../../../assets/builtin/images/preview/architecture.webp'
import office from '../../../../assets/builtin/images/preview/property.webp'
import pottery from '../../../../assets/builtin/images/preview/craft.webp'

export function FormatPreview({ kind, proof, fr }: {kind:string; proof?:string; fr:boolean}) {
  const cover = entries.find((e) => e.m.id === 'showcase-' + proof)?.proof(fr ? 'fr' : 'en')
  switch (kind) {
    case 'quick':
      return <>
        <img src={office} alt=""/>
        <img src={cover} alt=""/>
        <img src={courtyard} alt=""/>
      </>
    case 'books':
      return <span className="format-book">
        <span><i>{fr?'Plein air':'Open Air'}</i></span>
        <img src={courtyard} alt=""/>
      </span>
    case 'video':
    case 'videos':
      return <>
        <img src={pottery} alt=""/>
        <Play fill="currentColor" size={30}/>
      </>
    case 'whiteboard':
      return <Lightbulb strokeWidth={1}/>
    case 'animation-2d':
      return <img src={ada} alt=""/>
    case 'diagrams':
      return (
        <svg viewBox="0 0 156 110" fill="white" stroke="#344b59" strokeWidth="2" strokeLinejoin="round">
          <path d="M55 27h43v28h18M58 40v46" fill="none" />
          <rect x="38" y="14" width="36" height="26" rx="3" />
          <path d="m46 25 7 7 12-12" fill="none"/>
          <rect x="87" y="44" width="33" height="25" rx="3" />
          <rect x="38" y="72" width="35" height="25" rx="3" />
          <path d="M93 56h21M44 84h23" />
        </svg>
      )
    case 'mockup':
    case 'website':
    case 'desktop':
    case 'mobile':
      return <>
        {kind!=='mobile' && <img className="format-site" src={kind==='desktop'?office:courtyard} alt=""/>}
        {(kind==='mobile'||kind==='mockup') && <img className="format-phone" src={office} alt=""/>}
      </>
    case 'free':
      return <Plus size={24}/>
    default:
      return <img src={cover} alt=""/>
  }
}
