import { useEffect, useRef, useState } from 'react'
import { Cloud, CloudCheck, CloudOff, RefreshCw } from 'lucide-react'
import { studioFetch } from '../platform'
import type { EditorProps } from './types'
import './projectSync.css'

interface Consent {
  revision: number
  enabled: boolean
  state: 'local' | 'pending' | 'synced' | 'conflict'
  bytes: number
}
export function ProjectSync({ x, close }: { x: EditorProps; close: () => void }) {
  const [data, set] = useState<Consent>()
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
              {data.state === 'conflict' && <p>Choose Sync now in Account to keep both versions.</p>}
              {data.state === 'pending' && (
                <button disabled={saving} onClick={() => toggle(true)}>
                  <RefreshCw /> Retry sync
                </button>
              )}
              <button disabled={saving} onClick={() => toggle(false)}>
                <CloudOff /> Pause on this device
              </button>
            </>
          ) : (
            <>
              <p>
                This project is local. Sync uploads its pages, text, layers, embedded images, brand
                colours, logos and timing. Future edits will sync automatically.
              </p>
              <p>
                Source videos, audio and private notes stay here. Reconnect the original media on another
                device.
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
