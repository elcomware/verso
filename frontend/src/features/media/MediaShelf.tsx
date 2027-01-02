import { neutral } from '../brand/brand'
import { useEffect, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { PreviewFile } from '../creation/PreviewFile'
import { defaults } from '../animation/timing'
import { blankPage, createProject } from '../projects/model'
import { FontPicker } from '../typography/FontPicker'
import type { Face } from '../typography/faces'
import { renderFace } from '../typography/localFonts'
import { ModelControls } from '../video/models/ModelControls'
import LibraryPicker from '../creative/LibraryPicker'
import type { WorkProps } from '../workspace/Workspace'
import { recordingRow } from './discoveryIndex'
import LocalConverter from './LocalConverter'
import { PrivateAudioShelf } from './PrivateAudioShelf'
import { labelFor, library, type Creation, type OnInsert } from './recordingLibrary'

export type ShelfKind='graphics'|'audio'|'video'|'models'|'fonts'
type Props = {
  kind:ShelfKind; workspace:WorkProps; close:()=>void; insert:OnInsert
  initialRecording?:{id:string;kind:'video'|'audio'|'voice'}
  generate:(kind:'audio'|'video')=>void
}
export default function MediaShelf({kind,workspace:x,close,insert,generate,initialRecording}:Props) {
  const policy=usePolicy()
  const {fr}=policy
  const t=(en:string,french:string)=>fr?french:en
  const [font,choose]=useState<Face>('Inter')
  const [text,write]=useState(t('Design in motion','Le design en mouvement'))
  const [project]=useState(()=>createProject(x.kits.data.brand??undefined))
  const page=project.pages[0]
  if(!policy.can('assets.read'))return null
  const edit=policy.can('projects.write')
  if(kind==='graphics')return <LibraryPicker page={blankPage(page.brand)} format="square" close={close}
    insert={(layers,name)=>{
      if(!edit || !policy.requireAccess('tool.graphics'))return false
      x.open({...project,name,locale:x.p.locale,format:'square',pages:[{...blankPage(page.brand),layers}]})
      return true
    }}/>
  if(kind==='models')return <section className="ml-shelf">
    <h2>{t('3D models','Modèles 3D')}</h2>
    <p>{t('Start a video with an imported model or one from a pack.','Commencez une vidéo avec un modèle importé ou issu d’un pack.')}</p>
    {edit && policy.enabled('video.stage') ?
      <ModelControls project={project.id} workspace={x.workspace} fr={fr} time={0} duration={5}
        change={model=>{
          if(!model || !policy.requireAccess('video.stage') || !policy.requireAccess('video'))return
          x.newVideo({...project,locale:x.p.locale,name:t('3D scene','Scène 3D'),
            pages:[{...blankPage(page.brand),duration:5,timing:{...defaults,model}}]})
        }}/> : <p>{t('3D editing is unavailable in this workspace.','L’édition 3D est indisponible dans cet espace.')}</p>}
  </section>
  if(kind==='fonts')return <section className="ml-shelf">
    <h2>{t('Fonts','Polices')}</h2>
    <FontPicker label={t('Typeface','Police')} value={font} onChange={choose} fr={fr}/>
    <label>{t('Preview text','Texte d’aperçu')}
      <input style={{fontFamily:renderFace(font)}} value={text} maxLength={60} onChange={e=>write(e.target.value)}/>
    </label>
    <button className="sb dark" disabled={!edit||!text.trim()} onClick={()=>{
      const brand={...(page.brand??neutral),font,heading:font}
      const sample=blankPage(brand)
      sample[x.p.locale].title=text.trim()
      x.open({...project,name:text.trim().slice(0,60),locale:x.p.locale,pages:[sample]})
    }}>{t('Start a design','Commencer une création')}</button>
  </section>
  return <Recordings kind={kind} {...{insert,generate,initialRecording}} workspace={x}/>
}
function Recordings({kind,insert,generate,initialRecording,workspace}:Pick<Props,'generate'|'insert'|'initialRecording'|'workspace'> & {kind:'audio'|'video'}) {
  const policy=usePolicy()
  const {fr}=policy
  const t=(en:string,french:string)=>fr?french:en
  const [rows,list]=useState<Creation[]>()
  const [query,search]=useState('')
  const [selected,select]=useState(initialRecording?.id??'')
  const [requested,request]=useState(initialRecording)
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  useEffect(()=>{
    let live=true
    library().then(items=>{
      if(live)list(items.filter(row=>row.engine.kind===kind || (kind==='audio' && row.engine.kind==='voice')))
    }).catch(()=>{if(live)fail(t('Recording history unavailable.','Historique indisponible.'))})
    return ()=>{live=false}
  },[kind])
  const filtered=rows?.filter(row=>[labelFor(row,fr),row.engine.provider,row.engine.model,row.credit].join(' ')
    .toLowerCase().includes(query.trim().toLowerCase()))
  const exact=filtered?.find(row=>row.id===selected&&(!requested||(row.engine.kind===requested.kind&&!!recordingRow(row,fr,policy.enabled('video'),policy.enabled('video.audio')))))
  const item=exact??(!requested?filtered?.[0]:undefined)
  return <section className="ml-shelf">
    <h2>{kind==='audio'?t('Audio and voice','Audio et voix'):t('Videos','Vidéos')}</h2>
    {kind==='audio'&&<PrivateAudioShelf key={workspace.workspace} workspace={workspace}/>}
    <p>{t('Saved search results and generated media in this workspace.',
      'Résultats de recherche et médias générés dans cet espace.')}</p>
    <input type="search" aria-label={t('Search recordings','Rechercher des enregistrements')}
      placeholder={t('Search recordings','Rechercher des enregistrements')} value={query} onChange={e=>{request(undefined);search(e.target.value)}}/>
    {error && <p role="alert">{error}</p>}
    {!error&&!rows && <progress/>}
    {requested&&rows&&!item&&<p role="status">{t('The requested recording is no longer available.','L’enregistrement demandé n’est plus disponible.')} <button className="sb" onClick={()=>{request(undefined);select('')}}>{t('Browse saved recordings','Parcourir les enregistrements')}</button></p>}
    {filtered?.length===0 && !requested && <p role="status">{t('No matching recordings.','Aucun enregistrement correspondant.')}</p>}
    {item && <div className="ml-recordings">
      <nav aria-label={t('Recordings','Enregistrements')}>
        {filtered?.map(row=><button key={row.id} aria-pressed={item.id===row.id} onClick={()=>{request(undefined);select(row.id)}}>
          {labelFor(row,fr)}<small>{row.engine.provider}</small>
        </button>)}
      </nav>
      <div>
        <PreviewFile key={item.id} item={item}/>
        <p>{item.engine.licence} · {item.credit}</p>
        <button className="sb dark" disabled={busy||!policy.can('projects.write')} onClick={async()=>{
          if(!policy.requireAccess('video') || (kind==='audio' && !policy.requireAccess('video.audio')))return
          wait(true);fail('')
          try {await insert(item,false)}
          catch { fail(t('Could not open this recording.','Impossible d’ouvrir cet enregistrement.')) }
          finally { wait(false) }
        }}>{t('Start a video','Commencer une vidéo')}</button>
      </div>
    </div>}
    <LocalConverter fr={fr}/>
    {features.ai && policy.enabled('ai') && <button className="sb" onClick={()=>generate(kind)}>
      {kind==='audio'?t('Generate audio','Générer du son'):t('Generate video','Générer une vidéo')}
    </button>}
  </section>
}
