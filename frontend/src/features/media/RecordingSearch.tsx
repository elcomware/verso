import { usePolicy } from '../../app/Policy'
import { PreviewActions } from '../plans/PreviewActions'
import { useEffect, useRef, useState } from 'react'
import { AudioLines, Clapperboard, Plus, Search, Component } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { id } from '../projects/model'
import { PreviewFile } from '../creation/PreviewFile'
import { decodeFile, library, type Creation, type OnInsert } from './recordingLibrary'
import { Reference } from './Stock'
import { localVideo, releaseVideo } from '../video/clipPreview'
import { decodeTrack } from '../video/motionAudio'

type Recording={id:string;sourceUrl:string;title:string;author:string;license:string;licenseUrl:string;attribution:string}
type Props={
  kind:'audio'|'video'
  fr:boolean
  insert:OnInsert
  initial:string
  generate:(seed:string)=>void
}
export function RecordingSearch({kind,fr,initial,generate,insert}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const rights = usePolicy()
  const [q,query]=useState(initial)
  const [licence,filter]=useState('all')
  const [items,list]=useState<Recording[]>()
  const [media,open]=useState<{item:Recording;file:Creation;seconds:number}>()
  const [approved,review]=useState(false)
  const [busy,wait]=useState(false)
  const [page,show]=useState(1)
  const [more,next]=useState(false)
  const [error,report]=useState('')
  const [notice,say]=useState('')
  const [playing,play]=useState('')
  const viewer=useRef<HTMLDivElement>(null)
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>()=>controller.current?.abort(),[])
  function reset(){
    report('');say('');review(false);open(undefined);play('')
  }
  const failure=t('Cannot load this recording. Check the file type, connection or search again.','Chargement impossible. Vérifiez le format, la connexion ou relancez la recherche.')
  async function request(path:string,handle:(data:any)=>Promise<void>){
    if(busy)return
    reset();wait(true)
    const c=new AbortController()
    controller.current=c
    try{
      const response=await studioFetch('/api/media/recordings'+path,{signal:c.signal,cache:'no-store'})
      if(!response.ok){
        report(response.status===429?t('Request limit reached. Try later.','Limite atteinte. Réessayez plus tard.'):failure)
        return
      }
      const data=await response.json()
      if(!c.signal.aborted)await handle(data)
    }catch{if(!c.signal.aborted)report(failure)}finally{wait(false)}
  }
  function find(n:number){
    if(!q.trim())return
    list(undefined)
    const params=new URLSearchParams({kind,q:q.trim(),page:String(n),license:licence})
    void request('?'+params,async data=>{show(n);next(data.more);list(data.items)})
  }
  function load(item:Recording){
    void request('/'+encodeURIComponent(item.id),async data=>{
      const file=decodeFile(data.data,data.type,kind)
      let seconds=0
      if(kind==='audio')seconds=(await decodeTrack(file)).duration
      else {
        const v=await localVideo(file,fr?'fr':'en')
        seconds=v.duration
        releaseVideo(v)
        if(seconds<1||seconds>86400)throw Error()
      }
      open({item,seconds,file:{
        id:id(),created:Date.now(),file,prompt:item.title,credit:item.attribution,
        providerRights:{source:'Wikimedia Commons',sourceUrl:item.sourceUrl,author:item.author,
          license:item.license,licenseUrl:item.licenseUrl,commercialUse:'verify',redistribution:'verify'},
        engine:{kind,id:'commons.'+kind,provider:'Wikimedia Commons',model:'Wikimedia Commons',licence:item.license,format:data.type},
      }})
      requestAnimationFrame(()=>viewer.current?.scrollIntoView({block:'nearest'}))
    })
    play(item.id)
  }
  async function use(save:boolean){
    if(!media||!approved||busy)return
    wait(true)
    report('')
    try{
      if(save){
        await library(media.file)
        say(t('Saved locally in History.','Enregistré dans l’historique local.'))
      }else await insert(media.file,false)
    }catch(e){
      report(save?t('Cannot save this item. Check free space and History.','Espace ou historique insuffisant.'):e instanceof Error?e.message:failure)
    }finally{wait(false)}
  }
  const Icon=kind==='audio'?AudioLines:Clapperboard
  return <div className="gen">
    <form className="gen-lookup" onSubmit={e=>{e.preventDefault();find(1)}}>
      <input type="search" aria-label={t('Search recordings','Chercher des enregistrements')} placeholder={t('Search Wikimedia Commons','Rechercher sur Wikimedia Commons')} disabled={busy} maxLength={100} value={q}
        onChange={e=>{query(e.target.value);list(undefined);reset()}}/>
      <select aria-label={t('Licence','Licence')} value={licence} disabled={busy}
        onChange={e=>{filter(e.target.value);list(undefined);reset()}}>
        <option value="all">{t('All licences','Toutes les licences')}</option>
        <option value="public">CC0 / {t('Public domain','Domaine public')}</option>
        <option value="by">CC BY</option>
      </select>
      <button className="gen-main" disabled={busy||!q.trim()}><Search/>{t('Search','Rechercher')}</button>
    </form>
    <div className="gen-line">
      <small>{t('Wikimedia Commons receives your search terms. Each preview loads one original up to 16 MB.','Les mots recherchés sont envoyés à Wikimedia Commons. Chaque aperçu charge un fichier de 16 Mo maximum.')}</small>
      {rights.enabled('ai') && <button data-access="ai" disabled={busy} onClick={()=>generate(q)}><Component/>{t('Generate instead','Générer')}</button>}
    </div>
    {busy&&<p role="status">{t('Loading…','Chargement…')}</p>}
    {error&&<div role="alert" className="gen-error">{error}</div>}
    {notice&&<div role="status" className="gen-help">{notice}</div>}
    {items&&<div className="gen-layout">
      <div className="gen-controls">
        {items.map(item=><button key={item.id} disabled={busy} className="gen-history" aria-pressed={playing===item.id} onClick={()=>load(item)}>
          <Icon/><span>{item.title}<small>{item.author} · {item.license}</small></span>
        </button>)}
        {!items.length&&<p>{t('No compatible recordings on this page.','Aucun fichier compatible sur cette page.')}</p>}
        <div className="gen-title">
          <button disabled={busy||page===1} onClick={()=>find(page-1)}>{t('Previous','Précédent')}</button>
          <span>{page}</span>
          <button disabled={busy||!more} onClick={()=>find(page+1)}>{t('Next','Suivant')}</button>
        </div>
      </div>
      <div className="gen-panel" ref={viewer} role="region" aria-label={t('Selected recording','Enregistrement sélectionné')}>
        {media?<><strong>{media.item.title} · {media.seconds.toFixed(1)} s</strong>
          <div className="gen-preview"><PreviewFile item={media.file}/></div>
          <div className="gen-line">
            <Reference href={media.item.sourceUrl}>Wikimedia Commons</Reference>
            <Reference href={media.item.licenseUrl}>{media.item.license}</Reference>
          </div>
          <small>{media.file.engine.format} · {(media.file.file.size/1048576).toFixed(2)} {fr?'Mo':'MB'}</small>
          <small>{media.item.attribution}</small>
          <label className="gen-check"><input type="checkbox" disabled={busy} checked={approved} onChange={e=>review(e.target.checked)}/>
            {t('I verified the rights and will retain the credit.','J’ai vérifié les droits et je conserve le crédit.')}
          </label>
          <PreviewActions access={['assets.online',kind==='audio'?'video.audio':'video']} fr={fr}>
            <button disabled={!approved||busy} className="gen-main" onClick={()=>use(false)}><Plus/>{t('Create video project','Créer un projet vidéo')}</button>
          </PreviewActions>
          <div className="gen-actions">
            <button disabled={!approved||busy||!!notice} onClick={()=>use(true)}>{t('Save to History','Enregistrer dans l’historique')}</button>
          </div>
        </>:<div className="gen-empty"><Icon/>{t('Select a recording to preview it.','Sélectionnez un enregistrement pour le prévisualiser.')}</div>}
      </div>
    </div>}
  </div>
}
