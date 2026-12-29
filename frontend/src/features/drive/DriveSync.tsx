import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CopyPlus, RefreshCw } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { localNamespace } from '../../adapters/platform'
import type { Project } from '../projects/model'
import {
  applyVersion, choices, compare, links, syncChange, watch,
  type Choice, type Operation, type Review,
} from './driveSync'
import './driveSync.css'

export function DriveSync({ fr, save }: { fr: boolean; save: () => Promise<void> }) {
  const t = (en: string, french: string) => fr ? french : en
  const scope = useRef(localNamespace())
  const policy = usePolicy()
  const [expanded, open] = useState(false)
  const [rows, list] = useState<Choice[]>([])
  const [selected, select] = useState('')
  const [review, show] = useState<Review>()
  const [saved, refresh] = useState(links)
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [message, note] = useState('')
  const link = saved.find((v) => v.id === selected)
  const changed = saved.filter((v) => v.auto && v.changed).length
  const choice = rows.find((v) => v.id === selected)
  const state = review?.state
  const tooLarge = !!(policy.matrix && review?.remote && review.remote.pages.length > policy.pages)
  const lock = useRef(false)
  useEffect(() => {
    const update = () => refresh(links())
    window.addEventListener(syncChange, update)
    window.addEventListener('storage', update)
    return () => {
      window.removeEventListener(syncChange, update)
      window.removeEventListener('storage', update)
    }
  }, [])
  if (!policy.can('projects.write')) return null

  async function run(work: () => Promise<void>) {
    if (lock.current || !policy.requireAccess('sync.google')) return
    lock.current = true
    wait(true)
    fail(false)
    note('')
    try {
      if (scope.current !== localNamespace()) throw Error()
      await save()
      await work()
    } catch {
      fail(true)
      show(undefined)
    } finally {
      lock.current = false
      wait(false)
    }
  }
  async function load() {
    const items = await choices(scope.current)
    list(items)
    select('')
    show(undefined)
  }
  function inspect(item: Choice, version?: string) {
    select(item.id)
    show(undefined)
    void run(async () => show(await compare(scope.current, item, version)))
  }
  function apply(operation: Operation) {
    if (!review) return
    void run(async () => {
      await applyVersion(scope.current, review, operation)
      show(undefined)
      await load()
      note(operation === 'send'
        ? t('Version saved in Drive.', 'Version enregistrée dans Drive.')
        : operation === 'both'
          ? t('Both drafts are in My projects. Your original is unchanged.', 'Les deux projets sont enregistrés. Votre original est intact.')
          : t('Local draft updated. Open it in My projects.', 'Projet local mis à jour. Ouvrez-le dans Projets.'))
    })
  }
  function detail(label: string, project?: Project) {
    return <div>
      <small>{label}</small>
      {project ? <>
        <strong>{project.name}</strong>
        <span>{new Date(project.updated).toLocaleString(fr ? 'fr' : 'en')}</span>
        <span>r{project.revision} · {project.pages.length} {project.pages.length === 1 ? 'page' : 'pages'}</span>
        <span>{project.pages[0][project.locale].title.slice(0, 100)}</span>
      </> : <span>{t('No local draft', 'Aucun projet local')}</span>}
    </div>
  }
  return (
    <section className="drive-sync" data-access="sync.google">
      <div className="google-actions">
        <button type="button" className="sb" disabled={busy} aria-expanded={expanded}
          onClick={() => { open(true); void run(load) }}>
          <RefreshCw size={15} /> {t('Sync now', 'Synchroniser')}
        </button>
        {expanded && <button type="button" className="sb" disabled={busy}
          onClick={() => { open(false); show(undefined); list([]) }}>
          {t('Close comparison', 'Fermer la comparaison')}
        </button>}
      </div>
      {!!changed && <small role="status">{t('Drive changes to review', 'Modifications à vérifier')} · {changed}</small>}
      {expanded && <>
        <p>{t(
          'Choose a draft to compare devices. You confirm each update. Audio and video originals stay separate.',
          'Choisissez un projet à comparer. Vous confirmez chaque transfert. Les originaux audio et vidéo restent séparés.',
        )}</p>
        <select aria-label={t('Compare a draft', 'Comparer un projet')} disabled={busy} value={selected}
          onChange={(e) => {
            const item = rows.find((v) => v.id === e.target.value)
            if (item) inspect(item)
            else { select(''); show(undefined); note('') }
          }}>
          <option value="">{t('Select a draft', 'Choisir un projet')}</option>
          {rows.map((r) => <option key={r.id} value={r.id}>
            {r.name} · {r.local ? r.remote ? t('Both', 'Les deux') : t('This device', 'Cet appareil') : 'Drive'}
          </option>)}
        </select>
        {busy && <small role="status">{t('Checking drafts…', 'Vérification…')}</small>}
        {!busy && !rows.length && !error && <small>{t('No drafts found.', 'Aucun projet.')}</small>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{t(
          'Check Drive access and your saved draft. Choose Sync now to compare again before retrying.',
          'Vérifiez l’accès à Drive et le projet enregistré. Relancez la comparaison avant de réessayer.',
        )}</p>}
        {review && <>
          {review.heads.length > 1 && choice &&
            <select aria-label={t('Drive version', 'Version Drive')} value={review.head.file.id} disabled={busy}
              onChange={(e) => inspect(choice, e.target.value)}>
              {review.heads.map((v) => <option key={v.file.id} value={v.file.id}>{v.name} · {v.file.digest.slice(0, 8)}</option>)}
            </select>}
          <div className="ds-compare">
            {detail(t('This device', 'Cet appareil'), review.local?.project)}
            {review.remote && detail('Google Drive', review.remote)}
            {!review.remote && state === 'send' && review.head && <div>
              <small>Google Drive</small>
              <strong>{review.head.name}</strong>
              <span>{t('Previous version will be kept.', 'La version précédente sera conservée.')}</span>
            </div>}
          </div>
          {state === 'same' && <p role="status">{t('Up to date.', 'À jour.')}</p>}
          {state === 'send' && <p>{t(
            'Save text, comments and embedded images to Synced drafts in Drive. Anyone with folder access may see them.',
            'Enregistrez textes, commentaires et images dans Synced drafts. Toute personne ayant accès au dossier peut les voir.',
          )}</p>}
          {state === 'update' && <p>{t(
            'A newer Drive version is available. This draft has no local edits since its last sync.',
            'Une version plus récente est disponible. Ce projet n’a pas été modifié ici depuis la dernière synchronisation.',
          )}</p>}
          {(state === 'conflict' || state === 'missing') && <p role="alert">{t(
            'Changes overlap or the version history is incomplete. Your local draft will stay untouched. You can also restore individual copies in Google Drive.',
            'Modifications concurrentes ou historique incomplet. Votre projet local reste intact. Vous pouvez aussi restaurer une copie dans Google Drive.',
          )}</p>}
          {tooLarge && <p role="alert">{t('This draft exceeds your plan’s page limit.', 'Ce projet dépasse le nombre de pages de votre formule.')}</p>}
          <div className="google-actions">
            {state === 'send' && <button className="sb" disabled={busy} type="button" onClick={() => apply('send')}>
              <ArrowUpFromLine size={16} /> {t('Send to Drive', 'Envoyer vers Drive')}
            </button>}
            {(state === 'receive' || state === 'update') && <button className="sb" disabled={busy || tooLarge}
              type="button" onClick={() => apply('receive')}>
              <ArrowDownToLine size={16} /> {state === 'receive' ? t('Get this draft', 'Importer ce projet') : t('Use Drive version', 'Utiliser la version Drive')}
            </button>}
            {review.copy && <button className="sb" type="button" disabled={busy || tooLarge} onClick={() => apply('both')}>
              <CopyPlus size={16} /> {review.local ? t('Keep both', 'Conserver les deux') : t('Restore a copy', 'Restaurer une copie')}
            </button>}
          </div>
          {link && <label><input type="checkbox" disabled={busy} checked={!!link.auto}
            onChange={(e) => { try { watch(selected, e.target.checked) } catch { fail(true) } }} />
            {t('Check this draft for Drive updates while Verso is open', 'Vérifier les mises à jour de ce projet quand Verso est ouvert')}
          </label>}
        </>}
      </>}
    </section>
  )
}
