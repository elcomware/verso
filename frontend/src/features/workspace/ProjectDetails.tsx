import { useEffect, useState, type ReactNode } from 'react'
import { History, Pencil } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { formatInfo } from '../projects/formats'
import type { Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import type { LibraryItem } from './projectLibrary'

type Facts = {
  bytes: number
  count: number
  cover?: Pick<Project, 'format'|'locale'> & {page:Project['pages'][number]}
}

async function savedFacts(item:LibraryItem, signal:AbortSignal):Promise<Facts> {
  const id = item.document?.id ?? item.id
  const url = (item.document ? '/api/articles/' : '/api/projects/')+encodeURIComponent(id)
  const response = await studioFetch(url,{cache:'no-store',signal})
  if(!response.ok) throw Error()
  const text = (await response.text()).trim()
  const doc = JSON.parse(text)
  if(doc.id!==id || doc.revision!==item.revision) throw Error()
  // This measures the serialized document, excluding external media and
  // historical versions. It isn't the size of a portable archive.
  const bytes = new Blob([text]).size
  if(item.document) return {bytes,count:doc.blocks.length}
  const {format,locale,pages}: Project = doc
  return {bytes,count:pages.length,cover:{format,locale,page:pages[0]}}
}

type Props = {
  item: LibraryItem
  folder: string
  fr: boolean
  cover: ReactNode
  rename?: ()=>void
  history?: ()=>void
}

export function ProjectDetails({item,folder,fr,cover,rename,history}:Props) {
  const t=(en:string,french:string)=>fr?french:en
  const locale=fr?'fr-FR':'en-GB'
  const [facts,read]=useState<Facts|null>()
  useEffect(()=>{
    const controller = new AbortController()
    savedFacts(item,controller.signal).then(info=>{
      if(!controller.signal.aborted)read(info)
    }).catch(()=>{if(!controller.signal.aborted)read(null)})
    return ()=>controller.abort()
  },[item.id,item.revision])

  const source = facts?.cover
  const kind = {
    poster:t('Poster','Affiche'), carousel:t('Carousel','Carrousel'),
    infographic:t('Infographic','Infographie'), diagram:t('Diagram','Diagramme'),
    video:t('Video','Vidéo'), article:'Article', book:t('Book','Livre'),
  }[item.contentType]
  const unit = !facts ? 'byte' : facts.bytes>=1e6?'megabyte':facts.bytes>=1000?'kilobyte':'byte'
  const size = facts && new Intl.NumberFormat(locale,{style:'unit',unit,maximumFractionDigits:2})
    .format(facts.bytes/(unit==='megabyte'?1e6:unit==='kilobyte'?1000:1))
  return <>
    <div className="recent-summary">
      <span className="recent-cover">{source ?
        <Preview p={source.page} format={source.format} lang={source.locale} scale={0.45} still/> :
        item.document || facts===null ? cover : null}
      </span>
    </div>
    <div className="details-data">
      <div className="sx">
        <strong>{item.name}</strong>
        {rename&&<button type="button" className="iconbtn" aria-label={t('Rename','Renommer')} onClick={rename}><Pencil size={16}/></button>}
      </div>
      <dl>
        <dt>Format</dt><dd>{kind}</dd>
        {source&&<><dt>{t('Canvas','Toile')}</dt><dd>{formatInfo(source.format).slice(0,2).join(' × ')} px</dd></>}
        {facts&&<><dt>{item.document?t('Blocks','Blocs'):t('Pages','Pages')}</dt><dd>{facts.count}</dd></>}
        <dt>{t('Document size','Taille du document')}</dt><dd className="document-bytes" title={String(facts?.bytes??'')}>{size??(facts===null?t('Unavailable','Indisponible'):'…')}</dd>
        <dt>{t('Folder','Dossier')}</dt><dd>{folder}</dd>
        <dt>{t('Author','Auteur')}</dt><dd>{item.author||t('Not recorded','Non renseigné')}</dd>
        <dt>{t('Revision','Révision')}</dt><dd>{item.revision}</dd>
        <dt>{t('Last edited','Modifié le')}</dt><dd>{new Date(item.updated).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</dd>
      </dl>
      {history&&<button type="button" className="sx" onClick={history}>
        <History size={15}/>{t('Version history','Historique des versions')}
      </button>}
    </div>
  </>
}
