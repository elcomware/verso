import { features } from '../../app/release'
import { useEffect, useRef, useState } from 'react'
import { Cloud, CloudCheck, CloudOff, RefreshCw } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import type { EditorProps } from '../../app/types'
import { SharePages } from './SharedReviews'
import { RevisionReview } from '../review/RevisionReview'
import type { AudioKind, AudioTransfer } from './sourceTransfer'
import { usePolicy } from '../../app/Policy'
import './projectSync.css'

interface Consent {
  revision: number
  enabled: boolean
  state: 'local' | 'pending' | 'synced' | 'conflict'
  bytes: number
}
export function ProjectSync({ x, close }: { x: EditorProps; close: () => void }) {
  const { can } = usePolicy()
  const [sharing, share] = useState(false)
  const [review, compare] = useState(false)
  const [data, set] = useState<Consent>()
  const [revoked, disable] = useState(false)
  const [progress, report] = useState('')
  const [recording, confirmRecording] = useState<AudioTransfer>()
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
  async function originals(kind: AudioKind | 'video', upload: boolean, confirmed?: AudioTransfer) {
    if (!can(upload ? 'assets.write' : 'assets.read')) return
    if (revoked || !data?.enabled || data.state !== 'synced' || sending.current) return
    sending.current = true
    busy(true)
    fail('')
    report(fr ? 'Vérification…' : 'Checking originals…')
    try {
      const { transferSources, reviewRecording } = await import('./sourceTransfer')
      if (upload && kind !== 'video' && !confirmed) {
        confirmRecording(await reviewRecording(x.p, kind))
        report('')
        return
      }
      confirmRecording(undefined)
      const count = await transferSources(x.p, kind, upload, report, confirmed)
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
      if (!upload) x.sourcesChanged?.()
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
  const trackName = (kind: AudioKind) =>
    kind === 'voice' ? (fr ? 'Voix' : 'Voice') : fr ? 'Bande-son' : 'Soundtrack'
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
                  if (!e.currentTarget.open) confirmRecording(undefined)
                }}>
                  <summary>{fr ? 'Fichiers vidéo et audio' : 'Video and audio files'}</summary>
                  <p>
                    {fr
                      ? 'Envoyez uniquement les fichiers que vous pouvez partager. La restauration conserve vos originaux locaux.'
                      : 'Upload only files you have permission to share. Restore fills missing files and keeps existing originals.'}
                  </p>
                  {recording && can('assets.write') ? (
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
                  ) : (['video', 'audio', 'voice'] as const).map((kind) =>
                    kind === 'video' && !videos ? null : (
                      <div key={kind}>
                        <b>
                          {kind === 'video'
                            ? (fr ? 'Vidéos' : 'Videos') + ' · ' + videos
                            : trackName(kind)}
                        </b>
                        {can('assets.write') && <button
                          disabled={saving}
                          onClick={() => originals(kind, true)}
                          aria-label={fr ? 'Envoyer ' + (kind === 'video' ? 'les vidéos' : trackName(kind)) : 'Upload ' + kind}
                        >
                          {fr ? 'Envoyer' : 'Upload'}
                        </button>}
                        {can('assets.read') && <button
                          disabled={saving}
                          onClick={() => originals(kind, false)}
                          aria-label={fr ? 'Restaurer ' + (kind === 'video' ? 'les vidéos' : trackName(kind)) : 'Restore ' + kind}
                        >
                          {fr ? 'Restaurer' : 'Restore'}
                        </button>}
                      </div>
                    ),
                  )}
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
                {features.video && 'Video and audio originals stay local until you reopen Sync project and choose Upload.'}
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
