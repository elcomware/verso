import { features } from '../../app/release'
import { useEffect, useRef, useState } from 'react'
import { Cloud, CloudCheck, CloudOff, RefreshCw } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import type { EditorProps } from '../../app/types'
import { SharePages } from './SharedReviews'
import { RevisionReview } from '../review/RevisionReview'
import type { AudioKind, AudioTransfer } from './sourceTransfer'
import { slotLabel, slots, type Slot } from '../video/audioMix'
import type { AudioReview } from './accountAudio'
import { usePolicy } from '../../app/Policy'
import './projectSync.css'

interface Consent {
  revision: number
  enabled: boolean
  state: 'local' | 'pending' | 'synced' | 'conflict'
  bytes: number
}
export function ProjectSync({ x, close }: { x: EditorProps; close: () => void }) {
  const { can, enabled } = usePolicy()
  const audioEnabled=enabled('video.audio')
  const [sharing, share] = useState(false)
  const [review, compare] = useState(false)
  const [data, set] = useState<Consent>()
  const [revoked, disable] = useState(false)
  const [progress, report] = useState('')
  const [recording, confirmRecording] = useState<AudioTransfer>()
  const [batch,reviewBatch]=useState<AudioReview>()
  const [local,setLocal]=useState<Slot[]>([])
  const [remote,setRemote]=useState<Slot[]>([])
  const [published,setPublished]=useState(false)
  const [mixStatus,setMixStatus]=useState<'separate'|'changed'|'local'|'synced'|'unavailable'>()
  const videos = new Set(x.p.pages.flatMap((g) => (g.timing?.source ? [g.timing.source.asset] : [])))
    .size
  const fr = x.p.locale === 'fr'
  const [error, fail] = useState('')
  const [saving, busy] = useState(false)
  const sending = useRef(false)
  const path = '/api/project-sync/' + x.p.id
  useEffect(() => {
    let live = true
    if (x.signedIn)
      void (async () => {
        await x.save()
        if (!live) return
        const r = await studioFetch(path)
        if (!r.ok) throw Error('Save the project before choosing sync.')
        const row: Consent = await r.json()
        if (live) set(row)
      })().catch((e) => {
        if (live) fail(e.message)
      })
    return () => {
      live = false
    }
  }, [x.p.id, x.signedIn])
  async function inventory(){
    if(!audioEnabled)return
    try {
      const {storedSlots}=await import('../video/motionAudio')
      setLocal(await storedSlots(x.p.id))
      if(can('assets.read')){
        const {accountInventory}=await import('./accountAudio')
        const result=await accountInventory(x.p.id)
        setRemote(result.slots)
        setPublished(result.published)
        setMixStatus(result.status)
      }
    } catch {
      // An older host may only have individual recordings.
      setMixStatus('unavailable')
      setRemote([])
    }
  }
  async function originals(kind: AudioKind | 'video' | 'mix', upload: boolean, confirmed?: AudioTransfer, review?:AudioReview) {
    if (!can(upload ? 'assets.write' : 'assets.read') || (kind!=='video'&&!audioEnabled)) return
    if (revoked || !data?.enabled || data.state !== 'synced' || sending.current) return
    sending.current = true
    busy(true)
    fail('')
    report(fr ? 'Vérification…' : 'Checking originals…')
    try {
      if(kind==='mix'){
        const {reviewAudio,uploadAudio,restoreAudio}=await import('./accountAudio')
        if(!review){
          reviewBatch(await reviewAudio(x.p,upload))
          report('')
          return
        }
        reviewBatch(undefined)
        if(upload)await uploadAudio(x.p.id,review,report)
        else {
          await restoreAudio(x.p.id,review,report)
          x.sourcesChanged?.()
        }
        await inventory()
        report(upload?(fr?'Envoi terminé':'Upload complete'):(fr?'Restauration terminée':'Restore complete'))
        return
      }
      const { transferSources, reviewRecording } = await import('./sourceTransfer')
      if (upload && kind !== 'video' && !confirmed) {
        confirmRecording(await reviewRecording(x.p, kind))
        report('')
        return
      }
      confirmRecording(undefined)
      const count = await transferSources(x.p, kind, upload, report, confirmed)
      if(kind!=='video')await inventory()
      report(
        count
          ? upload
            ? fr
              ? 'Envoi terminé'
              : 'Upload complete'
            : fr
              ? 'Restauration terminée'
              : 'Restore complete'
          : fr
            ? 'Déjà disponible ici'
            : 'Already available here',
      )
    } catch (e) {
      report('')
      if (e instanceof Error && 'status' in e && [401, 403, 413].includes(Number(e.status))) {
        const full = e.status === 413
        if (!full) disable(true)
        fail(full
          ? fr ? 'Stockage du compte plein. Libérez de l’espace puis réessayez. Vos originaux restent ici.'
               : 'Account storage is full. Free space and retry. Your originals are safe here.'
          : fr ? 'Accès à la synchronisation interrompu. Les transferts sont arrêtés. Vérifiez votre compte avant de vous reconnecter.'
               : 'Sync access ended. Transfers have stopped. Check your account before signing in again.')
        return
      }
      const interrupted =
        e instanceof TypeError || (e instanceof Error && e.message.startsWith('Transfer interrupted'))
      fail(
        interrupted && upload
          ? fr ? 'Envoi interrompu. Reconnectez-vous puis choisissez Envoyer pour reprendre.'
               : 'Upload interrupted. Reconnect and choose Upload to resume.'
          : interrupted && !upload
          ? fr
            ? 'Téléchargement interrompu. Reconnectez-vous puis choisissez Restaurer pour reprendre.'
            : 'Download interrupted. Reconnect and choose Restore to resume.'
          : e instanceof Error
            ? e.message
            : 'Transfer interrupted.',
      )
    } finally {
      if (!upload&&kind!=='mix') x.sourcesChanged?.()
      sending.current = false
      busy(false)
    }
  }
  async function toggle(enabled: boolean) {
    if (!data || sending.current) return
    sending.current = true
    fail('')
    busy(true)
    try {
      const r = await studioFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: data.revision, enabled }),
      })
      if (!r.ok)
        throw Error(
          r.status === 409
            ? 'Your project changed. Close and reopen Sync project to check the latest version.'
            : 'Could not change sync. Your local copy is safe.',
        )
      const next: Consent = await r.json()
      set(next)
      if (next.state === 'synced' || !next.enabled) {
        close()
        x.notify(next.enabled ? 'Saved and synced' : 'Sync paused on this device')
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not change sync.')
    } finally {
      busy(false)
      sending.current = false
    }
  }
  const trackName = (kind: AudioKind) => slotLabel(kind,fr)
  const transferName=(kind:Slot|'video')=>kind.replace(/^soundtrack/,'audio')
  const canRestore=(k:Slot)=>remote.includes(k)||(mixStatus==='unavailable'&&(k==='soundtrack'||k==='voice'))
  const trackRows=slots.filter(k=>local.includes(k)||canRestore(k))
  const reviewTracks=batch?.upload?batch.local.tracks.map(t=>({slot:t.slot,name:t.file.name})):
    batch?.remote.tracks.map(t=>({slot:slots.find(s=>transferName(s)===t.slot)!,name:t.name}))
  const removed=batch?.upload?batch.remote.tracks.filter(t=>!batch.local.tracks.some(here=>transferName(here.slot)===t.slot)):[]
  const replacing=batch&&(batch.upload?batch.remote.tracks.length>0:batch.local.tracks.length>0)
  const otherChanged=batch&&batch.upload&&batch.remote.published&&batch.remote.version!==batch.local.version
  if (sharing && can('reviews.share')) return <SharePages x={x} back={() => share(false)} close={close}/>
  if (review && can('revisions.read')) return <RevisionReview x={x} close={close} back={() => compare(false)} />
  return (
    <section className="ps-consent" aria-label="Project storage">
      <div className="ps-name">
        <Cloud size={18} />
        <b>{x.p.name}</b>
      </div>
      {!x.signedIn ? (
        <>
          <p>
            Guest projects stay on this device. To move this design, export an editable project and
            import it after signing in.
          </p>
          <button
            onClick={() => {
              close()
              x.accountSettings?.()
            }}
          >
            Account settings
          </button>
        </>
      ) : data ? (
        <>
          <p>
            {x.accountEmail} ·{' '}
            {data.bytes < 1048576
              ? Math.ceil(data.bytes / 1024) + ' KB'
              : (data.bytes / 1048576).toFixed(2) + ' MB'}
          </p>
          {data.enabled ? (
            <>
              <strong role="status">
                {data.state === 'synced'
                  ? 'Sync is on'
                  : data.state === 'conflict'
                    ? 'Conflicting versions'
                    : 'Waiting to sync'}
              </strong>
              <p>
                Edits sync with your account. Pausing keeps the account copy and stops updates on this
                device.
              </p>
              {features.video && data.state === 'synced' && !revoked && (can('assets.read') || can('assets.write')) && (
                <details className="source-tools" onToggle={(e) => {
                  if (!e.currentTarget.open) {confirmRecording(undefined);reviewBatch(undefined)}
                  else void inventory()
                }}>
                  <summary>{fr ? 'Fichiers vidéo et audio' : 'Video and audio files'}</summary>
                  {batch ? (
                    <div className="ps-recording ps-mix">
                      <b>{batch.upload?(fr?'Pistes à envoyer':'Tracks to upload'):(fr?'Pistes à restaurer':'Tracks to restore')} · {reviewTracks?.length}</b>
                      <ul>
                        {reviewTracks?.map(({slot,name})=><li key={slot}><strong>{trackName(slot)}</strong>{name||'—'}</li>)}
                      </ul>
                      {otherChanged&&<p role="alert">{fr?'Le mixage du compte a changé sur un autre appareil.':'Another device has saved a different mix.'}</p>}
                      {replacing&&<p>{batch.upload?
                        (fr?'Le mixage du compte sera remplacé. Les pistes absentes de cette liste seront retirées du compte.':
                          'This replaces the account mix. Tracks missing from this list will be removed from the account.'):
                        (fr?'Ce mixage remplacera toutes les pistes et tous les réglages de ce projet sur cet appareil.':
                          'This replaces every local track and its settings in this project, including unsynced edits.')}</p>}
                      {!!removed.length&&<p className="ps-removed">{fr?'Pistes retirées du compte':'Removed from account'} · {removed.map(t=>t.name||t.slot).join(', ')}</p>}
                      {batch.upload&&!!reviewTracks?.length&&<p>
                        {fr?'Confirmez le droit de partager les enregistrements complets, y compris les parties coupées. Les réglages seront ensuite synchronisés automatiquement.':
                          'Confirm permission to send the complete recordings, including trimmed sections. Future mix settings sync automatically.'}
                      </p>}
                      <div>
                        <button disabled={saving} onClick={()=>reviewBatch(undefined)}>{batch.upload?(fr?'Annuler l’envoi':'Cancel upload'):(fr?'Annuler':'Cancel restore')}</button>
                        <button className="ps-allow" disabled={saving} onClick={()=>originals('mix',batch.upload,undefined,batch)}>
                          {batch.upload?(fr?'Confirmer l’envoi':'Confirm upload'):(fr?'Confirmer la restauration':'Confirm restore')}
                        </button>
                      </div>
                    </div>
                  ) : recording && can('assets.write') ? (
                    <div className="ps-recording">
                      <b>{trackName(recording.kind)} · {recording.file.name}</b>
                      <p>
                        {fr
                          ? 'Confirmez que vous pouvez envoyer au compte l’enregistrement intégral, y compris les parties coupées, et les réglages de mixage.'
                          : 'Confirm you have permission to send the entire recording, including trimmed sections, and its mix settings to this account.'}
                      </p>
                      <button disabled={saving} onClick={() => confirmRecording(undefined)}>
                        {fr ? 'Annuler l’envoi' : 'Cancel upload'}
                      </button>
                      <button className="ps-allow" disabled={saving}
                        onClick={() => originals(recording.kind, true, recording)}>
                        {fr ? 'Confirmer l’envoi' : 'Confirm upload'}
                      </button>
                    </div>
                  ) : <>
                    {audioEnabled&&<>
                      {mixStatus==='local'&&<strong>{fr?'Modifications audio sur cet appareil':'Audio changes on this device'}</strong>}
                      {mixStatus==='changed'&&<strong>{fr?'Le compte contient un autre mixage':'The account has a different mix'}</strong>}
                      {mixStatus==='synced'&&<strong>{fr?'Mixage synchronisé':'Audio mix synced'}</strong>}
                      {mixStatus==='unavailable'&&<p>{fr?'Vérification du mixage impossible. Vérifiez la connexion et la version du serveur.':
                        'Could not check the account mix. Check your connection and account server version.'}</p>}
                      <div className="ps-mix-actions">
                        {can('assets.write')&&<button className="ps-allow" disabled={saving} onClick={()=>originals('mix',true)}>
                          {fr?'Envoyer tout l’audio':'Upload all audio'}</button>}
                        {can('assets.read')&&<button disabled={saving} onClick={()=>originals('mix',false)}>
                          {fr?'Restaurer tout l’audio':'Restore all audio'}</button>}
                      </div>
                      <p>{fr?'Le mixage se charge à l’ouverture du projet synchronisé. Après un ajout, un remplacement ou une suppression, renvoyez tout l’audio.':
                        'The mix loads when you open the synced project. Upload all audio again after adding, replacing or removing tracks.'}</p>
                      <div className="ps-counts">
                        <b>{fr?'Sur cet appareil':'This device'} · {local.length}</b>
                        {mixStatus&&mixStatus!=='unavailable'&&<strong>{fr?'Compte':'Account'} · {remote.length}</strong>}
                      </div>
                    </>}
                    {(['video',...trackRows] as const).map(kind=>{
                      const video=kind==='video'
                      if(video&&!videos)return null
                      const label=video?(fr?'Vidéos':'Videos'):trackName(kind)
                      return <div className="ps-track" key={kind}>
                        <b>{label}{video?' · '+videos:''}</b>
                        {can('assets.write')&&(video||!published&&local.includes(kind))&&<button
                          disabled={saving} onClick={()=>originals(kind,true)}
                          aria-label={fr?'Envoyer '+label:'Upload '+transferName(kind)}>
                          {fr?'Envoyer':'Upload'}</button>}
                        {can('assets.read')&&(video||canRestore(kind)&&!local.includes(kind))&&<button
                          disabled={saving} onClick={()=>originals(kind,false)}
                          aria-label={fr?'Restaurer '+label:'Restore '+transferName(kind)}>
                          {fr?'Restaurer':'Restore'}</button>}
                        {!video&&published&&local.includes(kind)&&<small>{remote.includes(kind)?
                          (fr?'Les deux':'On both'):(fr?'Sur cet appareil':'Local only')}</small>}
                      </div>
                    })}
                  </>}
                  {progress && <span role="status">{progress}</span>}
                </details>
              )}
              {can('reviews.share') && data.state === 'synced' && !revoked && !x.p.pages.some(p => p.edition === 'account-brand') &&
                <button disabled={saving} onClick={() => share(true)}>
                  {fr ? 'Partager des pages' : 'Share selected pages'}
                </button>}
              {can('revisions.read') && <button disabled={saving || revoked} onClick={() => compare(true)}>
                {data.state === 'conflict'
                  ? fr ? 'Comparer les versions' : 'Compare versions'
                  : fr ? 'Historique des versions' : 'Version history'}
              </button>}
              {data.state === 'pending' && (
                <button disabled={saving} onClick={() => toggle(true)}>
                  <RefreshCw /> Retry sync
                </button>
              )}
              <button disabled={saving || revoked} onClick={() => toggle(false)}>
                <CloudOff /> Pause on this device
              </button>
            </>
          ) : (
            <>
              <p>
                This project is local. {x.organisationName && <strong>Members with project access in {x.organisationName} will be able to open this copy. </strong>}
                Sync uploads its pages, text, layers, embedded images, brand
                colours, logos and timing. Future edits will sync automatically.
              </p>
              <p>
                {features.video && 'Recordings stay here until you choose Sync project → Video and audio files → Upload all audio. Video files have a separate upload.'}
                Review comments sync with the project. Private notes stay here.
              </p>
              <button className="ps-allow" disabled={saving} onClick={() => toggle(true)}>
                <CloudCheck />
                {saving ? 'Syncing…' : 'Enable sync'}
              </button>
            </>
          )}
        </>
      ) : (
        !error && <p role="status">Checking this project…</p>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={saving} onClick={close}>
        {data?.enabled ? 'Close sync settings' : 'Cancel'}
      </button>
    </section>
  )
}
