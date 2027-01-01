import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CopyPlus, RefreshCw, ShieldCheck } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { syncScope } from './syncLocation'
import { Dialog } from '../../ui/UI'
import { Preview } from '../rendering/Preview'
import type { Project } from '../projects/model'
import {
  applyVersion, choices, compare, links, syncChange, watch,
  type Choice, type Operation, type Review,
} from './driveSync'
import { mediaProblem } from './drivePackage'
import type { DriveMedia } from './driveMedia'
import './driveSync.css'

export function DriveSync({ fr, save }: { fr: boolean; save: () => Promise<void> }) {
  const t = (en: string, french: string) => fr ? french : en
  const scope = useRef(syncScope())
  const policy = usePolicy()
  const [expanded, open] = useState(false)
  const [rows, list] = useState<Choice[]>([])
  const [selected, select] = useState('')
  const [review, show] = useState<Review>()
  const [saved, refresh] = useState(links)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [progress, report] = useState('')
  const [message, note] = useState('')
  const link = saved.find((v) => v.id === selected)
  const changed = saved.filter((v) => v.auto && v.changed).length
  const choice = rows.find((v) => v.id === selected)
  const state = review?.state
  const conflict=state==='conflict'&&!review?.fill&&!!review?.copy
  const dismiss=()=>{if(!busy){show(undefined);select('')}}
  const tooLarge = !!(policy.matrix && review?.remote && review.remote.pages.length > policy.projectLimit(review.remote))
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
    fail('')
    note('')
    try {
      if (scope.current !== syncScope()) throw Error()
      await save()
      await work()
    } catch (e) {
      fail(mediaProblem(e, fr) || t(
        'Check Drive access, device storage and your saved draft. Choose Sync now to compare again.',
        'Vérifiez l’accès à Drive, le stockage et le projet enregistré. Relancez la comparaison.',
      ))
      show(undefined)
    } finally {
      lock.current = false
      report('')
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
      const label = operation === 'send' ? t('Saving to Drive', 'Enregistrement sur Drive')
        : t('Restoring project', 'Restauration du projet')
      report(label + '…')
      await applyVersion(scope.current, review, operation, (completed, total) =>
        report(label + ' · ' + completed + ' / ' + total))
      show(undefined)
      await load()
      note(operation === 'send'
        ? t('Version saved in Drive.', 'Version enregistrée dans Drive.')
        : operation === 'both'
          ? t('Both drafts are in My projects. Your original is unchanged.', 'Les deux projets sont enregistrés. Votre original est intact.')
          : t('Local draft updated. Open it in My projects.', 'Projet local mis à jour. Ouvrez-le dans Projets.'))
    })
  }
  function detail(label: string, project?: Project, media?: DriveMedia, preview=project) {
    const sizes = new Map([...(media?.tracks ?? []), ...(media?.clips ?? [])].map(v => [v.digest, v.size]))
    const total = [...sizes.values()].reduce((sum, n) => sum + n, 0)
    return <div>
      <small>{label}</small>
      {project ? <>
        {conflict&&preview?.pages[0]&&<div className="ds-photo">
          <Preview p={preview.pages[0]} format={preview.format} lang={preview.locale} still/>
        </div>}
        <strong>{project.name}</strong>
        <span>{new Date(project.updated).toLocaleString(fr ? 'fr' : 'en')}</span>
        <span>r{project.revision} · {project.pages.length} {project.pages.length === 1 ? 'page' : 'pages'}</span>
        {media && total > 0 && <span>
          {t('Audio', 'Audio')} · {media.tracks.length}/12 · {t('Video', 'Vidéo')} · {media.clips.length}
          {' · '}{(total / 1048576).toFixed(1)} {fr ? 'Mio' : 'MiB'}
        </span>}
        <span>{project.pages[0][project.locale].title.slice(0, 100)}</span>
      </> : <span>{t('No local draft', 'Aucun projet local')}</span>}
    </div>
  }
  const comparison = review && <>
          {conflict&&<p className="ds-compare-intro">{t('Compare the two saved versions before creating a separate copy.','Comparez les deux versions enregistrées avant de créer une copie distincte.')}</p>}
          {review.heads.length > 1 && choice &&
            <select aria-label={t('Drive version', 'Version Drive')} value={review.head.file.id} disabled={busy}
              onChange={(e) => inspect(choice, e.target.value)}>
              {review.heads.map((v) => <option key={v.file.id} value={v.file.id}>{v.name} · {v.file.digest.slice(0, 8)}</option>)}
            </select>}
          <div className="ds-compare">
            {detail(t('This device', 'Cet appareil'), review.local?.project ?? review.empty, review.local?.media)}
            {review.remote && detail('Google Drive', review.remote, review.incoming?.media, review.copy)}
            {!review.remote && state === 'send' && review.head && <div>
              <small>Google Drive</small>
              <strong>{review.head.name}</strong>
              <span>{t('Previous version will be kept.', 'La version précédente sera conservée.')}</span>
            </div>}
          </div>
          {state === 'same' && <p role="status">{t('Up to date.', 'À jour.')}</p>}
          {state === 'send' && <p>{t(
            'Send the project, including comments, images, videos and all audio tracks, to Drive. Anyone with folder access may see them.',
            'Envoyez le projet avec les commentaires, images, vidéos et pistes audio. Toute personne ayant accès au dossier peut les voir.',
          )}</p>}
          {state === 'update' && <p>{t(
            'A newer Drive version is available. This draft has no local edits since its last sync.',
            'Une version plus récente est disponible. Ce projet n’a pas été modifié ici depuis la dernière synchronisation.',
          )}</p>}
          {review.fill && <p>{t(
            'This browser already has the document. Download its media without changing the shared project.',
            'Le document est déjà présent. Téléchargez ses médias sans modifier le projet partagé.',
          )}</p>}
          {!review.fill && (state === 'conflict' || state === 'missing') && <p role="alert">{t(
            'Changes overlap or the version history is incomplete. Your local draft will stay untouched. You can also restore individual copies in Google Drive.',
            'Modifications concurrentes ou historique incomplet. Votre projet local reste intact. Vous pouvez aussi restaurer une copie dans Google Drive.',
          )}</p>}
          {tooLarge && <p role="alert">{t('This draft exceeds your plan’s page limit.', 'Ce projet dépasse le nombre de pages de votre formule.')}</p>}
          {conflict&&<div className="ds-safe-choice"><ShieldCheck size={20} aria-hidden/><span><strong>{t('Keep both versions','Conserver les deux versions')}</strong><small>{t('Save the Drive version as a separate editable project. Neither original is replaced.',
            'Enregistrez la version Drive comme projet modifiable distinct. Aucun original n’est remplacé.')}</small></span></div>}
          <div className="google-actions">
            {conflict&&<button type="button" className="sb" disabled={busy} onClick={dismiss}>
              {t('Cancel','Annuler')}</button>}
            {state === 'send' && <button className="sb" disabled={busy} type="button" onClick={() => apply('send')}>
              <ArrowUpFromLine size={16} /> {t('Send to Drive', 'Envoyer vers Drive')}
            </button>}
            {(review.fill || state === 'receive' || state === 'update') && <button className="sb" disabled={busy || tooLarge}
              type="button" onClick={() => apply('receive')}>
              <ArrowDownToLine size={16} /> {review.fill ? t('Get project media', 'Récupérer les médias') : state === 'receive' ? t('Get this draft', 'Importer ce projet') : t('Use Drive version', 'Utiliser la version Drive')}
            </button>}
            {review.copy && <button className={conflict?"sb dark":"sb"} type="button" disabled={busy || tooLarge} onClick={() => apply('both')}>
              <CopyPlus size={16} /> {review.local || review.empty ? t('Keep both', 'Conserver les deux') : t('Restore a copy', 'Restaurer une copie')}
            </button>}
          </div>
          {link && !conflict && <label><input type="checkbox" disabled={busy} checked={!!link.auto}
            onChange={(e) => { try { if(scope.current!==syncScope())throw Error(); watch(selected, e.target.checked) } catch { fail(t('Check storage.', 'Vérifiez le stockage.')) } }} />
            {t('Check this draft for Drive updates while Verso is open', 'Vérifier les mises à jour de ce projet quand Verso est ouvert')}
          </label>}
        </>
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
          'Choose a project to compare. Each transfer includes its original media, animation and audio settings.',
          'Chaque transfert comprend les médias originaux et les réglages d’animation et de son du projet choisi.',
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
        {busy && <small role="status">{progress || t('Checking drafts…', 'Vérification…')}</small>}
        {!busy && !rows.length && !error && <small>{t('No drafts found.', 'Aucun projet.')}</small>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {conflict?<Dialog title={t('Choose a version','Choisir une version')} width={570} close={dismiss}
          onEscape={dismiss} closeLabel={t('Close','Fermer')}>
          <div className="ds-conflict">{comparison}</div>
        </Dialog>:comparison}
      </>}
    </section>
  )
}
