import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Preview } from '../Preview'
import type { Project } from '../model'
import { studioFetch } from '../platform'
import type { EditorProps } from './types'

type Version = { revision: number; updated: string; author: string }
type Review = {
  local: number
  cloud: number
  dirty: boolean
  behind: boolean
  versions: Version[]
}
type Action = 'both' | 'restore' | 'replace' | 'refresh'

function Draft({ doc, page, title, author, date }: {
  doc: Project; page: number; title: string; author: string; date: string
}) {
  return <figure>
    <strong>{title}</strong>
    <div className="ps-proof">
      {doc.pages[page] ? <Preview p={doc.pages[page]} lang={doc.locale} format={doc.format} /> : '—'}
    </div>
    <figcaption>
      <b>{doc.name}</b>
      <span>{author}</span>
      <time dateTime={doc.updated}>{date}</time>
    </figcaption>
  </figure>
}

export function RevisionReview({x, back, close}: {x: EditorProps; back: () => void; close: () => void}) {
  const [pair, show] = useState<{local: Project; review: Review}>()
  const [preview, render] = useState<Project>()
  const [n, choose] = useState(0)
  const [page, select] = useState(0)
  const [confirm, ask] = useState<Action>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const sending = useRef(false)
  const base = '/api/project-sync/' + x.p.id
  const fr = x.p.locale === 'fr'
  const label = (en: string, french: string) => fr ? french : en
  const date = (iso: string) => new Date(iso).toLocaleString(fr ? 'fr' : 'en-GB')
  const unavailable = label('History unavailable. Check your connection and reopen Sync project.', 'Historique indisponible. Vérifiez votre connexion et rouvrez la synchronisation.')
  const stale = label('A draft changed. Reopen Sync project to compare again.', 'Une version a changé. Rouvrez la synchronisation pour comparer à nouveau.')
  useEffect(() => {
    let live = true
    async function load() {
      const [here, there] = await Promise.all([
        studioFetch('/api/projects/' + x.p.id), studioFetch(base + '/versions')
      ])
      if (!here.ok || !there.ok) throw Error(unavailable)
      const local: Project = await here.json()
      const review: Review = await there.json()
      if (review.local !== local.revision || review.local !== x.lastRevision?.()) throw Error(stale)
      if (live) {
        show({local, review})
        choose(review.cloud)
      }
    }
    load().catch(e => { if (live) fail(e.message === stale ? stale : unavailable) })
    return () => { live = false }
  }, [base])
  useEffect(() => {
    if (!n) return
    let live = true
    async function load() {
      const response = await studioFetch(base + '/versions/' + n)
      if (!response.ok) throw Error()
      const doc: Project = await response.json()
      if (live) render(doc)
    }
    load().catch(() => { if (live) fail(unavailable) })
    return () => { live = false }
  }, [n, base])

  async function resolve(action: Action) {
    if (!pair || sending.current || !preview || !x.reloadProject) return
    sending.current = true
    wait(true)
    fail('')
    const {local, cloud} = pair.review
    async function commit(copyId?: string) {
      if (x.lastRevision?.() !== local) throw Error(stale)
      const response = await studioFetch(base + '/resolve', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({action, local, cloud, revision:n, copyId})
      })
      if (!response.ok) throw Error(response.status === 409 ? stale : unavailable)
      return await response.json() as Project
    }
    try {
      let doc: Project
      if (action === 'both') {
        const {makeBackup, openBackup} = await import('../portable')
        const copy = await openBackup(await makeBackup(pair.local))
        doc = await copy.restore(() => commit(copy.project.id))
      } else doc = await commit()
      x.reloadProject(doc)
      close()
      x.notify(action === 'both'
        ? label('Both saved. Find the local copy in Projects.', 'Deux versions conservées. Copie locale dans Projets.')
        : label('Saved and synced', 'Enregistré et synchronisé'))
    } catch (e) {
      fail(e instanceof Error && !(e instanceof TypeError) ? e.message : unavailable)
      ask(undefined)
    } finally {
      wait(false)
      sending.current = false
    }
  }

  const review = pair?.review
  const version = review?.versions.find(v => v.revision === n)
  const latest = n === review?.cloud
  const total = Math.max(pair?.local.pages.length ?? 0, preview?.pages.length ?? 0)
  return <section className="ps-consent ps-history" aria-label={label('Version history','Historique des versions')} aria-busy={busy}>
    <button disabled={busy} onClick={back}><ArrowLeft size={16}/>{label('Back to sync','Retour à la synchronisation')}</button>
    {review && <label>{label('Account version','Version du compte')}
      <select value={n} disabled={busy} onChange={e => {
        choose(Number(e.target.value)); render(undefined); ask(undefined); select(0); fail('')
      }}>
        {review.versions.map(v => <option key={v.revision} value={v.revision}>
          #{v.revision} · {date(v.updated)}{v.revision === review.cloud ? label(' · Latest',' · Dernière') : ''}
        </option>)}
      </select>
    </label>}
    {pair && review && preview && version ? <>
      <div className="ps-compare">
        <Draft doc={pair.local} page={page} title={label('This device','Cet appareil')} author={x.accountEmail ?? ''} date={date(pair.local.updated)} />
        <Draft doc={preview} page={page} title={label('Account','Compte')} author={version.author} date={date(version.updated)} />
      </div>
      {total > 1 && <label>Page
        <select value={page} onChange={e => select(Number(e.target.value))}>
          {Array.from({length:total}, (_,i) => <option key={i} value={i}>{i+1} / {total}</option>)}
        </select>
      </label>}
      {confirm ? <>
        <p>{confirm === 'replace'
          ? label('Use this device’s draft on all synced devices? The previous account version stays in history.', 'Utiliser la version locale sur tous les appareils synchronisés ? La version du compte reste dans l’historique.')
          : label('Restore this version as a new revision on all synced devices?', 'Restaurer cette version sur tous les appareils synchronisés en créant une nouvelle révision ?')}</p>
        <button className="ps-allow" disabled={busy} onClick={() => resolve(confirm)}>{label('Confirm','Confirmer')}</button>
        <button disabled={busy} onClick={() => ask(undefined)}>{label('Cancel','Annuler')}</button>
      </> : review.behind && latest ? review.dirty ? <>
        <p>{label('Keep both saves this draft as a separate local project and opens the account version.', 'Conserver les deux crée une copie locale séparée et ouvre la version du compte.')}</p>
        <button disabled={busy} className="ps-allow" onClick={() => resolve('both')}>{label('Keep both','Conserver les deux')}</button>
        <button disabled={busy} onClick={() => ask('replace')}>{label('Replace account version','Remplacer la version du compte')}</button>
      </> : <button disabled={busy} onClick={() => resolve('refresh')}>{label('Use account version','Utiliser la version du compte')}</button>
        : !latest && !review.behind && !review.dirty
          ? <button className="ps-allow" disabled={busy} onClick={() => ask('restore')}>{label('Restore this version','Restaurer cette version')}</button>
          : review.dirty || review.behind ? <p>{label('Sync the latest version before restoring an older one.', 'Synchronisez la dernière version avant de restaurer une ancienne version.')}</p> : null}
    </> : !error && <p role="status">{label('Loading versions…','Chargement des versions…')}</p>}
    {busy && <p role="status">{label('Saving…','Enregistrement…')}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
