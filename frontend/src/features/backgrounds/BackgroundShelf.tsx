import {useState,type ReactNode} from 'react'
import {ImagePlus,PackageOpen,Search} from 'lucide-react'
import {colourSearch,matchingPhotos,photoLabel} from './backgroundShelf'
import './backgroundShelf.css'

type Props={
  fr:boolean
  colour:ReactNode
  patterns:(query:string)=>ReactNode
  photos?:readonly (readonly [string,string])[]
  currentPhoto:string
  choosePhoto:(src:string)=>void
  openPhoto:()=>void
  openPacks?:()=>void
  sourceNote?:ReactNode
}
export function BackgroundShelf({fr,colour,patterns,photos,currentPhoto,choosePhoto,openPhoto,openPacks,sourceNote}:Props){
  const [query,search]=useState('')
  const t=(en:string,frText:string)=>fr?frText:en
  const shown=photos?matchingPhotos(photos,query):[]
  return <div className="bg-shelf">
    <label className="bg-shelf-search">
      <Search size={15} aria-hidden/>
      <input type="search" aria-label={t('Search backgrounds','Rechercher un arrière-plan')} value={query}
        placeholder={t('Search backgrounds','Rechercher un arrière-plan')} onChange={e=>search(e.target.value)}/>
    </label>
    {sourceNote}
    {colourSearch(query)&&<details className="bg-shelf-group" open>
      <summary>{t('Colour','Couleur')}</summary>
      <div className="bg-shelf-colour">{colour}</div>
    </details>}
    <details className="bg-shelf-group" open>
      <summary>{t('Textures','Textures')}</summary>
      {patterns(query)}
    </details>
    <details className="bg-shelf-group" open>
      <summary>{t('Photographs','Photographies')}</summary>
      <div className="gallery bg-photo-overview">
        {shown.map(([name,src])=><button key={name} type="button" className="tile"
          aria-pressed={src===currentPhoto} aria-label={photoLabel(name,fr)} onClick={()=>choosePhoto(src)}>
          <img src={src} alt=""/><span>{photoLabel(name,fr)}</span>
        </button>)}
      </div>
      {!shown.length&&<small role="status">{photos?t('No matching photographs.','Aucune photographie correspondante.'):t('Loading photographs…','Chargement des photographies…')}</small>}
      <button type="button" className="lineBtn" onClick={openPhoto}>
        <ImagePlus/>{t('Photo backgrounds','Arrière-plans photo')}
      </button>
    </details>
    {openPacks&&<button type="button" title={t('Packs','Packs')} className="lineBtn" onClick={openPacks}>
      <PackageOpen/>{t('My background packs','Mes packs d’arrière-plans')}
    </button>}
  </div>
}
