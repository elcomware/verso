import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import { DriveSync } from './DriveSync'
import { available, checkDriveChanges } from './driveSync'
import { StudioHelp } from '../workspace/StudioHelp'
import { localNamespace, studioFetch } from '../../adapters/platform'
import { request } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { snapshot } from './drivePackage'
import { publishParts } from './driveParts'
import { hasMedia } from './driveMedia'
import { validEntry, type DriveEntry, type Listing } from './driveDraft'

type Item = { id: string; originals?: boolean; digest?: string; time?: number; status?: 'current' | 'waiting' | 'blocked' | 'permission' }
const changed = 'studio:backup'
const store = () => localNamespace() + '.drive-backup.v1'
function read(): Item[] {
  try {
    const rows = JSON.parse(localStorage.getItem(store()) || '[]')
    if (Array.isArray(rows))
      return rows.filter((x) => x && typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x.id))
  } catch {
    /* No consent is the default. */
  }
  return []
}
export const driveBackupChange=changed
export function pendingDriveBackups(){
  const rows=read().filter(row=>available(row.id))
  return {selected:rows.length,waiting:rows.filter(row=>row.status==='waiting'||!row.status).length,
    blocked:rows.filter(row=>row.status==='blocked'||row.status==='permission').length}
}
function write(items: Item[]) {
  localStorage.setItem(store(), JSON.stringify(items))
  window.dispatchEvent(new Event(changed))
}
function record(id: string, result: Partial<Item>) {
  const current = read()
  if (current.some((item) => item.id === id))
    write(current.map((item) => (item.id === id ? { ...item, ...result } : item)))
}
// Date by the saved revision, so retries on a different day find the same
// folder. Older backups at the workspace root remain discoverable.
async function backupFolder(updated: string, name: string, allowed: () => boolean) {
  const day = new Date(updated).toISOString().slice(0, 10)
  const readFolder = async (expected?: DriveEntry) => {
    if (!allowed()) throw Error()
    const response = await studioFetch('/api/drive' + (expected ? '?parent=' + expected.id : ''), {
      cache: 'no-store',
    })
    if (!response.ok) throw Error()
    const listing: Listing = await response.json()
    const { folder, entries } = listing
    if (
      !validEntry(folder) || !folder.folder ||
      (expected && (folder.id !== expected.id || folder.name !== expected.name || folder.parentId !== expected.parentId)) ||
      !Array.isArray(entries) || entries.some((e) => !validEntry(e) || e.parentId !== folder.id)
    ) throw Error()
    return listing
  }
  let listing = await readFolder()
  if (listing.entries.some((entry) => entry.name === name)) return listing
  for (const label of ['Backups · ' + day.slice(0, 7), day]) {
    if (!allowed()) throw Error()
    const matches = listing.entries.filter((entry) => entry.name === label)
    if (matches.length > 1) throw Error()
    let child = matches[0]
    if (!child) {
      const response = await studioFetch('/api/drive/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: label, parent: listing.folder.id }),
      })
      if (!response.ok) throw Error()
      child = await response.json()
    }
    if (!validEntry(child) || !child.folder || child.parentId !== listing.folder.id || child.name !== label)
      throw Error()
    listing = await readFolder(child)
  }
  return listing
}

let working: Promise<void> | undefined
export function backUpNow(force = false) {
  if (working) return working
  working = run(force).finally(() => {
    working = undefined
    window.dispatchEvent(new Event(changed))
  })
  return working
}
async function run(force: boolean) {
  const scope = store()
  const selected = read()
  if (!selected.length) return
  let online = false
  if (navigator.onLine)
    try {
      const res = await studioFetch('/api/account/google/status', { cache: 'no-store' })
      online = res.ok && (await res.json()).drive === true
    } catch {
      /* Retry only while Verso is open. */
    }
  for (const item of selected) {
    const id = item.id
    const allowed = () => scope === store() && available(id) && read().some((x) => x.id === id && x.originals === item.originals)
    if (!allowed()) continue
    try {
      if (!online) {
        record(id, { status: 'waiting' })
        continue
      }
      const project = await request<Project>('/' + encodeURIComponent(id) + '?purpose=drive-copy')
      if (project.id !== id) throw Error()
      const { blob: data, digest, media, frames } = await snapshot(project)
      if (!allowed()) continue
      // Old installations approved documents and embedded images only.
      if (hasMedia(media) && item.originals !== true) {
        if (item.status !== 'permission') record(id, { status: 'permission' })
        continue
      }
      if (digest === item.digest && !force) {
        if (item.status !== 'current') record(id, { status: 'current' })
        continue
      }
      if (!force && item.time && Date.now() - item.time < 15 * 60_000) {
        record(id, { status: 'waiting' })
        continue
      }
      const label =
        Array.from(project.name.replace(/[\\/\p{Cc}\p{Cf}]/gu, ' ').trim())
          .slice(0, 52)
          .join('') || 'Verso'
      const name = label + ' · r' + project.revision + ' · ' + digest.slice(0, 16) + '.json'
      if (!allowed()) continue
      await publishParts(async (path, init) => {
        if (!allowed() || item.originals !== true) throw Error()
        const response = await studioFetch(path, { cache: 'no-store', ...init })
        if (!response.ok || !allowed()) throw Error()
        return response
      }, frames)
      const listing = await backupFolder(project.updated, name, allowed)
      const existing = listing.entries.find((file) => file.name === name)
      if (!allowed()) continue
      let saved = existing
      if (!saved) {
        const response = await studioFetch(
          '/api/drive/upload?' + new URLSearchParams({ name, parent: listing.folder.id }),
          {
            method: 'POST',
            headers: { 'Content-Type': data.type },
            body: data,
          },
        )
        if (!response.ok) throw Error()
        saved = await response.json()
      }
      if (
        !saved ||
        !validEntry(saved) ||
        saved.digest !== digest ||
        saved.size !== data.size ||
        saved.mime !== data.type ||
        saved.parentId !== listing.folder.id ||
        saved.name !== name
      )
        throw Error()
      if (allowed()) record(id, { status: 'current', time: Date.now(), digest })
    } catch {
      if (allowed()) record(id, { status: 'blocked' })
    }
  }
}

// Only explicit, installation-specific selections are considered. No
// background job runs while Verso is closed or a different user is active.
export function useDriveBackups(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    let timer = 0
    const run = () => {
      void checkDriveChanges().catch(() => {})
      if (!document.hidden && read().length) void backUpNow().catch(() => {})
    }
    const later = () => {
      clearTimeout(timer)
      timer = window.setTimeout(run, 30_000)
    }
    const saved = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail
      if (read().some((d) => d.id === id)) {
        try {
          record(id, { status: 'waiting' })
        } catch {
          return
        }
        later()
      }
    }
    later()
    const interval = window.setInterval(run, 5 * 60_000)
    window.addEventListener('studio:saved', saved)
    window.addEventListener('online', run)
    window.addEventListener('studio:drivechange', run)
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('studio:saved', saved)
      window.removeEventListener('online', run)
      window.removeEventListener('studio:drivechange', run)
    }
  }, [enabled])
}

export function DriveBackups({
  fr,
  save,
  connected,
}: {
  fr: boolean
  save: () => Promise<void>
  connected: boolean
}) {
  const t = (a: string, b: string) => (fr ? b : a)
  const [items, list] = useState(read)
  const [rows, show] = useState<Summary[]>([])
  const [pick, select] = useState('')
  const [error, fail] = useState(false)
  const [busy, wait] = useState(false)
  const [expanded, open] = useState(false)
  useEffect(() => {
    const update = () => list(read())
    window.addEventListener(changed, update)
    window.addEventListener('storage', update)
    return () => {
      window.removeEventListener(changed, update)
      window.removeEventListener('storage', update)
    }
  }, [])
  async function act(action: () => Promise<void>) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      await action()
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  if (!connected && !items.length) return null
  return (
    <>
    {connected && <DriveSync fr={fr} save={save} />}
    <div className="drive-backups" data-access="sync.google">
      <div className="sx">
        <button
          type="button"
          className="sb"
          style={{ flexShrink: 1, minWidth: 0 }}
          aria-expanded={expanded}
          onClick={() => {
            open(!expanded)
            if (!expanded)
              void act(async () => {
                await save()
                show((await request<Summary[]>('')) || [])
              })
          }}
        >
          {t('Automatic draft backups', 'Sauvegardes automatiques')} · {items.length}
        </button>
        <StudioHelp fr={fr} icon={History} tone="blue"
          title={t('How Drive backups work', 'Comment fonctionnent les sauvegardes Drive ?')}
          footer={t(
            'Stopping a backup keeps existing copies in Drive.',
            'L’arrêt de la sauvegarde conserve les copies déjà présentes dans Drive.',
          )}>
          {t(
            'Verso saves a new version of each changed draft at most once every 15 minutes while online. Choose Back up now to save changes sooner.',
            'En ligne, Verso sauvegarde chaque projet modifié au plus une fois toutes les 15 minutes. Choisissez « Sauvegarder maintenant » pour enregistrer les changements plus tôt.',
          )}
          <br /><br />
          {t(
            'On another device, open Google Drive in this workspace, find the dated folder and choose Restore. This creates a new project. Later edits stay separate.',
            'Sur un autre appareil, ouvrez Google Drive dans cet espace, retrouvez le dossier daté et choisissez « Restaurer ». Vous obtenez un nouveau projet. Les modifications ultérieures restent indépendantes.',
          )}
        </StudioHelp>
      </div>
      {expanded && (
        <>
          <p>
            {t(
              'Enabling backup includes original videos, all audio tracks, animations, images and comments. Verso saves changes while open. Copies use Drive storage.',
              'La sauvegarde inclut les vidéos, toutes les pistes audio, les animations, les images et les commentaires. Verso sauvegarde les modifications tant qu’il est ouvert. Les copies occupent de l’espace sur Drive.',
            )}
          </p>
          {connected && (
            <div className="google-actions">
              <select
                disabled={busy}
                value={pick}
                aria-label={t('Choose a draft', 'Choisir un projet')}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">{t('Choose a draft', 'Choisir un projet')}</option>
                {rows
                  .filter((r) => available(r.id) && !items.some((x) => x.id === r.id))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
              <button
                className="sb"
                type="button"
                disabled={busy || !pick}
                onClick={() =>
                  void act(async () => {
                    const current = read()
                    if (!current.some((x) => x.id === pick))
                      write([...current, { id: pick, originals: true, status: 'waiting' }])
                    select('')
                    await backUpNow()
                  })
                }
              >
                {t('Enable backup', 'Activer la sauvegarde')}
              </button>
            </div>
          )}
          {items.map((item) => (
            <div key={item.id} className="google-actions">
              <span>
                {rows.find((p) => p.id === item.id)?.name || t('Saved draft', 'Projet enregistré')}
                <small>
                  {!available(item.id)
                    ? t('Paused while in trash', 'En pause dans la corbeille')
                    : !connected
                      ? t('Reconnect Drive', 'Reconnectez Drive')
                      : item.status === 'permission'
                        ? t('Paused until you include media', 'En pause en attendant votre accord')
                      : item.status === 'blocked'
                        ? t(
                            'Check access, storage, media permissions and private content',
                            'Vérifiez les accès, le stockage, les droits des médias et le contenu privé',
                          )
                        : item.status === 'current' && item.time
                          ? t('Last backup ', 'Sauvegarde du ') +
                            new Date(item.time).toLocaleString(fr ? 'fr' : 'en')
                          : t('Pending', 'En attente')}
                </small>
              </span>
              {connected && !item.originals && <button type="button" className="sb" disabled={busy}
                onClick={() => void act(async () => {
                  record(item.id, { originals: true, status: 'waiting' })
                  await backUpNow(true)
                })}>
                {t('Include media', 'Inclure les médias')}
              </button>}
              <button
                type="button"
                className="sb"
                disabled={busy}
                onClick={() => void act(async () => write(read().filter((x) => x.id !== item.id)))}
              >
                {t('Stop backup', 'Arrêter')}
              </button>
            </div>
          ))}
          {items.length > 0 && connected && (
            <button
              className="sb"
              type="button"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await save()
                  await backUpNow(true)
                })
              }
            >
              {t('Back up now', 'Sauvegarder maintenant')}
            </button>
          )}
          {error && (
            <p role="alert">
              {t('Check the local draft and storage.', 'Vérifiez le projet local et le stockage.')}
            </p>
          )}
        </>
      )}
    </div>
    </>
  )
}
