import { useEffect,useState } from 'react'
import { ArrowRight, Film, Image as ImageIcon, AudioLines, Search } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { ActionIcon } from '../../ui/ActionIcon'
import { Sample } from '../packs/PackSample'
import { envelopePath,signalEnvelope } from '../video/timelineWave'
import { browserDrafts, localNamespace, studioFetch } from '../../adapters/platform'
import { catalogueRows, filterDiscovery, type DiscoveryRow, type PackDiscoveryTarget } from './discoveryIndex'
import { discoveryRecordings } from './discoveryRecordings'
import './mixedDiscovery.css'

type Props={
  workspace:string
  images:DiscoveryRow[]
  imagesLoading:boolean
  openImage:(id:string)=>void
  openRecording:(ref:{id:string;kind:'video'|'audio'|'voice'})=>void
  openPack:(ref:PackDiscoveryTarget)=>void
}
type SourceState={rows:DiscoveryRow[];samples?:Map<string,Blob>;state:'loading'|'ready'|'unavailable'}
const pending:SourceState={rows:[],state:'loading'}
export function MixedDiscovery({workspace,images,imagesLoading,openImage,openRecording,openPack}:Props){
  const rights=usePolicy(),{fr}=rights
  const t=(en:string,french:string)=>fr?french:en
  const canRead=!!workspace&&workspace===localNamespace()&&rights.can('assets.read')
  const video=canRead&&rights.enabled('video')
  const audio=video&&rights.enabled('video.audio')
  // The existing native pack preview owner also requires projects.read.
  const packs=canRead&&!browserDrafts&&rights.can('projects.read')&&rights.enabled('packs')
  const [history,setHistory]=useState<SourceState>(pending)
  const [catalogue,setCatalogue]=useState<SourceState>(pending)
  const [kind,filterKind]=useState('')
  const [owner,filterOwner]=useState('')
  const [query,search]=useState('')
  const [page,turn]=useState(0)
  useEffect(()=>{
    let live=true
    const current=()=>live&&workspace===localNamespace()
    setHistory(pending)
    if(video||audio)void discoveryRecordings(workspace,fr,video,audio)
      .then(({rows,samples})=>{if(current())setHistory({rows,samples,state:'ready'})})
      .catch(()=>{if(current())setHistory({rows:[],state:'unavailable'})})
    else setHistory({rows:[],state:'ready'})
    return()=>{live=false}
  },[workspace,fr,video,audio])
  useEffect(()=>{
    const c=new AbortController()
    setCatalogue(pending)
    if(!packs){setCatalogue({rows:[],state:'ready'});return}
    void studioFetch('/api/pack-media/discovery',{cache:'no-store',signal:c.signal})
      .then(async response=>{if(!response.ok)throw Error('catalogue unavailable');return response.json()})
      .then(data=>{
        if(!c.signal.aborted&&workspace===localNamespace()){
          if(!Array.isArray(data?.packs)||data.packs.length>41)throw Error('catalogue unavailable')
          setCatalogue({rows:catalogueRows(data,fr),state:data.invalid?'unavailable':'ready'})
        }
      }).catch(()=>{if(!c.signal.aborted&&workspace===localNamespace())setCatalogue({rows:[],state:'unavailable'})})
    return()=>c.abort()
  },[workspace,packs,fr])
  if(!canRead||!workspace||workspace!==localNamespace())return null
  const all=[...images,...(video||audio?history.rows:[]),...(packs?catalogue.rows:[])]
  const rows=filterDiscovery(all,kind,owner,query)
  const perPage=12
  const pages=Math.max(1,Math.ceil(rows.length/perPage))
  const n=Math.min(page,pages-1)
  const current=rows.slice(n*perPage,(n+1)*perPage)
  const types=[['',t('All types','Tous les types')],['image',t('Images','Images')],['video',t('Video','Vidéo')],['audio',t('Audio and voice','Audio et voix')]] as const
  const owners=[['',t('All sources','Toutes les sources')],['image',t('Image library','Médiathèque d’images')],
    ...((video||audio)?[['recording',t('Saved recordings','Enregistrements')]]:[]),...(packs?[['catalogue',t('Pack catalogue','Catalogue de packs')]]:[])]
  const kindName=(v:DiscoveryRow['kind'])=>v==='image'?t('Image','Image'):v==='video'?t('Video','Vidéo'):t('Audio and voice','Audio et voix')
  const reviewed=imagesLoading||((video||audio)&&history.state==='loading')||(packs&&catalogue.state==='loading')
  return <section className="ml-discovery" aria-label={t('Discover assets','Découvrir les ressources')}>
    <div className="ml-discovery-filters">
      <label><Search size={16}/><input type="search" value={query} aria-label={t('Search assets','Rechercher les ressources')} placeholder={t('Find by name, type or source','Nom, type ou source')} onChange={e=>{search(e.target.value);turn(0)}}/></label>
      <label><span>{t('Type','Type')}</span><select aria-label={t('Discovery type','Type de ressource')} value={kind} onChange={e=>{filterKind(e.target.value);turn(0)}}>{types.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label><span>{t('Source','Source')}</span><select aria-label={t('Discovery source','Source de ressource')} value={owner} onChange={e=>{filterOwner(e.target.value);turn(0)}}>{owners.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    <small role="status">{rows.length} {t(rows.length===1?'result':'results',rows.length===1?'résultat':'résultats')}{reviewed&&' · '+t('Loading sources…','Chargement des sources…')}</small>
    {(video||audio)&&history.state==='unavailable'&&<p className="ml-discovery-note">{t('Saved recording history is unavailable.','Historique des enregistrements indisponible.')}</p>}
    {packs&&catalogue.state==='unavailable'&&<p className="ml-discovery-note">{t('Some pack catalogue entries are unavailable.','Certains éléments du catalogue sont indisponibles.')}</p>}
    {!current.length&&!reviewed&&<p>{t('No matching assets in these sources.','Aucune ressource correspondante dans ces sources.')}</p>}
    <div className="ml-discovery-grid">
      {current.map(row=>{
        const action=row.owner==='image'?t('Open image details','Ouvrir les détails de l’image'):row.owner==='recording'?t('Open recording','Ouvrir l’enregistrement'):t('Open in media packs','Ouvrir dans les packs multimédias')
        return <article key={row.key} data-discovery-owner={row.owner} data-discovery-kind={row.kind}>
          <button className="ml-discovery-tile" type="button" aria-label={action+': '+row.title} onClick={()=>{
            if(workspace!==localNamespace()||!rights.can('assets.read'))return
            if(row.owner==='image')openImage(row.ref.id)
            else if(row.owner==='recording'&&(row.kind==='video'?video:audio))openRecording(row.ref)
            else if(row.owner==='catalogue'&&packs)openPack(row.ref)
          }}>
            <span className="ml-discovery-art" aria-hidden="true">
              {row.owner==='image'?<img src={row.preview} loading="lazy" alt=""/>:
                row.owner==='catalogue'?<Sample workspace={workspace} pack={{revision:row.ref.revision,archived:false}}
                  item={{id:row.ref.id,mime:row.kind==='image'?'image/jpeg':row.kind==='video'?'video/mp4':'audio/wav'}}/>:
                  <DiscoveryRecordingVisual key={row.key} kind={row.kind} file={history.samples?.get(row.key)} workspace={workspace}/>}
            </span>
            <span className="ml-discovery-meta">
              <strong title={row.title}>{row.title}</strong>
              <small title={row.source}>{kindName(row.kind)} · {row.source}</small>
              <ArrowRight size={14} aria-hidden="true"/>
            </span>
          </button>
        </article>
      })}
    </div>
    {pages>1&&<footer><button className="sb" disabled={n===0} onClick={()=>turn(n-1)}>{t('Previous','Précédent')}</button>
      <span>{n+1} / {pages}</span><button className="sb" disabled={n===pages-1} onClick={()=>turn(n+1)}>{t('Next','Suivant')}</button></footer>}
  </section>
}


// Preview only the genuine current-workspace recording. Blob URLs never leave
// this mounted tile; no upload, playback, permission grant, or persisted copy.
// For audio, draw only a bounded real PCM WAV sample; compressed/large inputs
// keep a truthful audio-type visual and open in the native recording inspector.
function DiscoveryRecordingVisual({kind,file,workspace}:{kind:DiscoveryRow['kind'];file?:Blob;workspace:string}){
  const [picture,show]=useState(''),[wave,setWave]=useState('')
  useEffect(()=>{
    let active=true, url=''
    show('');setWave('')
    if(!file||workspace!==localNamespace())return
    if(kind==='video'){
      url=URL.createObjectURL(file)
      show(url)
    }else if(kind==='audio'&&file.type==='audio/wav'&&file.size<=4*1024*1024){
      void import('../video/motionAudio').then(({decodeTrack})=>decodeTrack(new File([file],'preview.wav',{type:file.type})))
        .then(buffer=>{
          if(!active||workspace!==localNamespace())return
          const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
          const peaks=signalEnvelope(channels,0,buffer.length,96,()=>1).peak
          setWave(envelopePath(peaks))
        }).catch(()=>{/* A real unavailable sample remains a type icon. */})
    }
    return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
  },[file,kind,workspace])
  if(picture&&kind==='video')return <video src={picture} preload="metadata" playsInline muted/>
  if(wave&&kind==='audio')return <svg data-discovery-waveform="true" viewBox="0 0 96 36" preserveAspectRatio="none"><line x1="0" x2="96" y1="18" y2="18"/><path d={wave}/></svg>
  const Icon=kind==='image'?ImageIcon:kind==='video'?Film:AudioLines
  return <ActionIcon icon={Icon} size={32}/>
}
