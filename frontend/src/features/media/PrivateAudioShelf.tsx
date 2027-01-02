import { useEffect, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { localNamespace } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { blankPage, createProject } from '../projects/model'
import type { WorkProps } from '../workspace/Workspace'
import { importSavedAudio, openSavedAudio, restoreTrack, savedAudio, forgetAudio, type SavedAudio } from '../video/motionAudio'
import { slotLabel, type AudioKind } from '../video/audioMix'
import './privateAudioShelf.css'

export function PrivateAudioShelf({workspace:x}:{workspace:WorkProps}){
  const rights=usePolicy(), {fr}=rights
  const t=(en:string,french:string)=>fr?french:en
  const read=rights.can('assets.read')&&rights.enabled('video.audio')&&rights.enabled('audio.library')
  const write=read&&rights.can('assets.write')&&rights.enabled('audio.import')&&rights.enabled('audio.save')
  const remove=read&&rights.can('assets.write')
  const reuse=read&&rights.can('projects.write')&&rights.enabled('video')&&rights.enabled('audio.import')&&rights.enabled('audio.add')
  const begin=useOperation(x.workspace,read,write,remove,reuse,rights.plan,JSON.stringify(rights.matrix),JSON.stringify(rights.licences))
  const current=useRef(rights)
  current.current=rights
  const [rows,list]=useState<SavedAudio[]>([])
  const [chosen,select]=useState('')
  const [kind,setKind]=useState<AudioKind>('soundtrack')
  const [query,search]=useState('')
  const [busy,wait]=useState(false)
  const [status,say]=useState('')
  const [error,warn]=useState('')
  const [confirm,ask]=useState<string>()
  const input=useRef<HTMLInputElement>(null)
  function guardFor(mode:'read'|'write'|'remove'|'reuse',observe=false){
    const token=begin(observe?'observe':'replace'), scope=localNamespace()
    return ()=>{
      token()
      const a=current.current
      if(scope!==localNamespace()||scope.includes('.pending.')||scope!==x.workspace||
        !a.can('assets.read')||!a.enabled('video.audio')||!a.enabled('audio.library')||
        (mode==='write'&&(!a.can('assets.write')||!a.enabled('audio.import')||!a.enabled('audio.save')))||
        (mode==='remove'&&!a.can('assets.write'))||
        (mode==='reuse'&&(!a.can('projects.write')||!a.enabled('video')||!a.enabled('audio.import')||!a.enabled('audio.add'))))
        throw Error('Audio library access changed.')
    }
  }
  async function refresh(guard:()=>void) {
    guard()
    const next=await savedAudio(guard)
    guard()
    list(next)
  }
  useEffect(()=>{
    list([]);select('');warn('');say('');ask(undefined);wait(false)
    if(!read)return
    const guard=guardFor('read',true)
    void refresh(guard).catch(()=>{try{guard();warn(t('Local audio unavailable.','Audio local indisponible.'))}catch{}})
  },[x.workspace,read,write,remove,reuse,rights.plan,JSON.stringify(rights.matrix),JSON.stringify(rights.licences)])
  async function run(mode:'write'|'remove'|'reuse',action:(guard:()=>void)=>Promise<void>){
    if(busy)return
    const guard=guardFor(mode)
    wait(true);warn('');say('')
    try{guard();await action(guard)}
    catch{try{guard();warn(t('Could not complete this action. Check the file, permissions and available storage.',
      'Action impossible. Vérifiez le fichier, les autorisations et le stockage disponible.'))}catch{}}
    finally{try{guard();wait(false)}catch{}}
  }
  const visible=rows.filter(row=>row.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const item=visible.find(row=>row.id===chosen)??visible[0]
  if(!read)return null
  return <section className="ml-private-audio" aria-label={t('My audio','Mes enregistrements')}>
    <header><h3>{t('My audio','Mes enregistrements')} <small>{rows.length}</small></h3>
      {write&&<div className="ml-private-actions">
        <select aria-label={t('Recording type','Type d’enregistrement')} value={kind} onChange={e=>setKind(e.target.value as AudioKind)} disabled={busy}>
          {(['soundtrack','voice','effects'] as const).map(k=><option key={k} value={k}>{slotLabel(k,fr)}</option>)}
        </select>
        <input ref={input} hidden type="file" accept="audio/*" aria-label={t('Import local audio file','Importer un fichier audio local')}
          onChange={e=>{
            const file=e.target.files?.[0];e.target.value=''
            if(!file)return
            void run('write',async guard=>{
              const result=await importSavedAudio(file,kind,guard)
              await refresh(guard);select(result.id)
              say(result.duplicate?t('Already in My audio.','Déjà dans mes enregistrements.'):t('Saved to My audio.','Enregistré dans mes enregistrements.'))
            })
          }}/>
        <button type="button" className="sb" disabled={busy} onClick={()=>input.current?.click()}><Upload size={16}/>{t('Import audio','Importer un son')}</button>
      </div>}
    </header>
    <p>{t('Private to this workspace on this device. Import up to 64 MiB per file, or save from the video editor. Rights must be checked before export.',
      'Privé dans cet espace sur cet appareil. Importez jusqu’à 64 Mio par fichier ou enregistrez depuis l’éditeur vidéo. Vérifiez les droits avant l’export.')}</p>
    {!!rows.length&&<input type="search" aria-label={t('Search My audio','Rechercher dans mes enregistrements')} value={query} onChange={e=>search(e.target.value)}/>}
    {!rows.length&&<small>{t('No saved local audio.','Aucun enregistrement local.')}</small>}
    {rows.length>0&&!visible.length&&<small>{t('No matching local audio.','Aucun enregistrement local correspondant.')}</small>}
    {item&&<div className="ml-recordings">
      <nav aria-label={t('Local recordings','Enregistrements locaux')}>
        {visible.map(row=><button key={row.id} className="ml-private-audio-row" type="button" aria-pressed={item.id===row.id} onClick={()=>select(row.id)}>
          <span>{row.name}</span><small>{row.saved&&slotLabel(row.saved,fr)} · {row.duration.toFixed(1)} s</small>
        </button>)}
      </nav>
      <div>
        <LocalPreview key={item.id} item={item} guard={()=>guardFor('read',true)} label={t('Preview local recording','Aperçu de l’enregistrement local')}/>
        <div className="ml-private-actions">
          {reuse&&<button className="sb dark" disabled={busy} onClick={()=>void run('reuse',async guard=>{
            const recording=await openSavedAudio(item.id,guard)
            const a=current.current
            if(!a.requireAccess('audio.'+recording.kind))return
            const draft=createProject(x.kits.data.brand??undefined)
            const page=blankPage(draft.pages[0].brand)
            page.duration=Math.max(1,Math.min(15,Math.ceil(recording.duration)))
            guard()
            // This makes a project reference to the same content-addressed
            // bytes. Export approval is deliberately false for each new use.
            const undo=await restoreTrack(draft.id,recording.file,{gain:.7,muted:false,approved:false},recording.kind)
            try{
              guard()
              x.newVideo({...draft,locale:x.p.locale,name:recording.file.name.slice(0,64),pages:[page]})
            }catch(e){await undo();throw e}
          })}>{t('Start a video','Commencer une vidéo')}</button>}
          {remove&&<button className="sb" disabled={busy} onClick={()=>ask(item.id)}>{t('Remove from My audio','Retirer de mes enregistrements')}</button>}
        </div>
      </div>
    </div>}
    {status&&<small role="status">{status}</small>}
    {error&&<small role="alert">{error}</small>}
    {confirm&&<Dialog title={t('Remove recording?','Retirer l’enregistrement ?')} close={()=>ask(undefined)} width={440}>
      <p>{t('Remove only the library shortcut. Projects using this recording retain their original audio.',
        'Retirez seulement le raccourci de la bibliothèque. Les projets utilisant cet enregistrement conservent leur son original.')}</p>
      <footer className="ml-private-actions">
        <button className="sb" onClick={()=>ask(undefined)}>{t('Cancel','Annuler')}</button>
        <button className="sb" disabled={busy} onClick={()=>void run('remove',async guard=>{
          await forgetAudio(confirm,guard);await refresh(guard);ask(undefined);select('')
        })}>{t('Remove from My audio','Retirer de mes enregistrements')}</button>
      </footer>
    </Dialog>}
  </section>
}


// Keep preview tied to the exact selected, verified original; never render
// the previous item's blob while a newly selected recording is loading.
function LocalPreview({item,guard,label}:{item:SavedAudio;guard:()=>()=>void;label:string}){
  const [url,show]=useState(''),[failed,fail]=useState(false)
  useEffect(()=>{
    let live=true,source=''
    const check=guard()
    void openSavedAudio(item.id,check).then(recording=>{
      if(!live)return
      check()
      source=URL.createObjectURL(recording.file)
      show(source)
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false;if(source)URL.revokeObjectURL(source)}
  },[item.id,item.blob])
  return failed?<small role="alert">{label} · —</small>:url?<audio src={url} controls preload="metadata" aria-label={label}/>:<progress/>
}
