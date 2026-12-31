import { useState, useEffect } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw, Copy } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { Dialog } from '../../ui/UI'
import { Preview } from '../rendering/Preview'
import { request } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { prepareProject } from './projectReuse'
import { HistoryThumbnail } from './HistoryThumbnail'
import './deviceHistory.css'

type Version = Pick<Summary, 'revision' | 'updated'>
export function DeviceHistory({
  item,
  workspace,
  close,
  save,
  notify,
  backLabel,
}: {
  backLabel?:string
  item: Version & { id: string }
  workspace: string
  close: () => void
  save: () => Promise<void>
  notify: (message: string) => void
}) {
  const rights = usePolicy()
  const t = (en: string, fr: string) => (rights.fr ? fr : en)
  const [versions, list] = useState<Version[]>([])
  const [selected, select] = useState(item.revision)
  const [preview, show] = useState<Project>()
  const [page, jump] = useState(0)
  const [confirm, ask] = useState<'restore' | 'copy'>()
  const [name, rename] = useState('')
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [problem, warn] = useState('')
  const url = '/' + encodeURIComponent(item.id)
  const begin = useOperation(
    workspace,
    item.id,
    selected,
    rights.plan,
    rights.matrix,
    rights.licences,
    rights.can('revisions.read'),
    rights.can('projects.write'),
    rights.can('assets.read'),
  )
  const changed = t(
    'This project changed. Reopen history before continuing.',
    'Ce projet a changé. Rouvrez son historique.',
  )
  const writable = rights.can('projects.write') && rights.can('assets.read')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    request<Version[]>(url + '/history', { signal })
      .then((rows) => {
        if (!signal.aborted) list([item, ...rows])
      })
      .catch(() => {
        if (!signal.aborted)
          fail(t('Device history is unavailable.', 'Historique indisponible sur cet appareil.'))
      })
    return () => controller.abort()
  }, [url, item.revision])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    request<Project>(selected === item.revision ? url : url + '/history/' + selected, { signal })
      .then((doc) => {
        if (signal.aborted) return
        if (doc.id !== item.id || doc.revision !== selected) throw Error(changed)
        show(doc)
      })
      .catch(() => {
        if (!signal.aborted) fail(changed)
      })
    return () => controller.abort()
  }, [url, selected, item.revision])
  const cancel = () => {
    if (!busy) ask(undefined)
  }
  async function commit() {
    if (
      !writable ||
      busy ||
      !preview ||
      !confirm ||
      preview.revision !== selected ||
      !rights.can('revisions.read')
    )
      return
    const guard = begin()
    lock(true)
    warn('')
    try {
      await save()
      guard()
      const head = await request<Project>(url)
      guard()
      if (head.id !== item.id || head.revision !== item.revision) throw Error(changed)
      const restoring = confirm === 'restore'
      const persist = async (next: Project) => {
        guard()
        const row = await request<Summary>('/' + encodeURIComponent(next.id), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        })
        if (row.id !== next.id || row.revision !== next.revision + 1) throw Error(changed)
        return row
      }
      if (restoring) {
        const doc = await prepareProject(preview, workspace, rights, 'restore')
        guard()
        const { checkLocalOriginals } = await import('../projects/portable')
        await checkLocalOriginals(doc, guard)
        const next = { ...doc, revision: head.revision }
        const row = await persist(next)
        guard()
        window.dispatchEvent(new CustomEvent('studio:drive-replaced', { detail: { ...next, ...row } }))
      } else {
        const { independentCopy } = await import('../projects/independentCopy')
        await independentCopy(preview, rights, '', guard, doc => persist({ ...doc, name: name.trim() }))
        guard()
      }
      window.dispatchEvent(new Event('studio:projectschange'))
      ask(undefined)
      if (restoring) close()
      notify(
        restoring
          ? t('Version restored', 'Version restaurée')
          : t('Copy saved in My projects', 'Copie enregistrée dans Mes projets'),
      )
    } catch (e) {
      if ((e as Error).name !== 'AbortError') warn((e as Error).message)
    } finally {
      lock(false)
    }
  }
  const version = (n: number) => t('Version ', 'Version ') + n
  const restoring = confirm === 'restore'
  return (
    <section className="device-history">
      <header>
        <h1>{t('Version history', 'Historique des versions')}</h1>
        <button type="button" className="sx" onClick={close} disabled={busy}>
          <ArrowLeft size={16} />
          {backLabel||t('Back to projects', 'Retour aux projets')}
        </button>
      </header>
      <div className="history-stage">
        <figure aria-busy={!preview && !error}>
          {preview && (
            <>
              <strong>{preview.name}</strong>
              <div className="history-proof">
                <Preview
                  key={selected + ':' + page}
                  p={preview.pages[page]}
                  format={preview.format}
                  lang={preview.locale}
                  scale={0.85}
                />
              </div>
              <figcaption>
                <button
                  aria-label={t('Previous page', 'Page précédente')}
                  disabled={!page}
                  onClick={() => jump(page - 1)}
                >
                  <ChevronLeft />
                </button>
                {page + 1} / {preview.pages.length}
                <button
                  aria-label={t('Next page', 'Page suivante')}
                  disabled={page >= preview.pages.length - 1}
                  onClick={() => jump(page + 1)}
                >
                  <ChevronRight />
                </button>
              </figcaption>
            </>
          )}
        </figure>
        <aside>
          <h2>{t('Saved versions', 'Versions enregistrées')}</h2>
          {error && <p role="alert">{error}</p>}
          <div className="history-rows">
            {versions.map((v) => (
              <button
                key={v.revision}
                aria-label={version(v.revision)}
                aria-pressed={v.revision === selected}
                onClick={() => {
                  if (selected !== v.revision) {
                    show(undefined)
                    jump(0)
                    select(v.revision)
                    fail('')
                  }
                }}
              >
                <HistoryThumbnail id={item.id} revision={v.revision}
                  url={v.revision===item.revision?url:url+'/history/'+v.revision}
                  active={v.revision===selected} preview={v.revision===selected?preview:undefined}/>
                <strong>
                  {new Date(v.updated).toLocaleString(rights.fr ? 'fr-FR' : 'en-GB', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </strong>
                <small>
                  {version(v.revision)}
                  {v.revision === item.revision && t(' · Current version', ' · Version actuelle')}
                </small>
              </button>
            ))}
          </div>
          <p>
            {t(
              'Restoring keeps the current version in device history.',
              'La version actuelle sera conservée dans l’historique local.',
            )}
          </p>
          {writable && (
            <>
              <button
                className="sb"
                disabled={!preview || !!error}
                onClick={() => {
                  warn('')
                  rename(preview!.name.slice(0, 68) + t(' (copy)', ' (copie)'))
                  ask('copy')
                }}
              >
                <Copy size={16} />
                {t('Save as a new project', 'Enregistrer comme nouveau projet')}
              </button>
              <button
                className="sb dark"
                disabled={!preview || !!error || selected === item.revision}
                onClick={() => {
                  warn('')
                  ask('restore')
                }}
              >
                <RotateCcw size={16} />
                {t('Restore this version', 'Restaurer cette version')}
              </button>
            </>
          )}
        </aside>
      </div>
      {confirm && preview && (
        <Dialog
          title={
            restoring
              ? t('Restore this version?', 'Restaurer cette version ?')
              : t('Save as a new project', 'Enregistrer comme nouveau projet')
          }
          width={490}
          close={cancel}
          onEscape={cancel}
        >
          <form
            className="recent-form"
            onSubmit={(e) => {
              e.preventDefault()
              void commit()
            }}
          >
            <div className="recent-summary">
              <span className="recent-cover">
                <Preview p={preview.pages[page]} format={preview.format} lang={preview.locale} />
              </span>
              <div>
                <strong>{preview.name}</strong>
                <small>{version(selected)}</small>
              </div>
            </div>
            {restoring ? (
              <p>
                {t(
                  'This version will become current. You can recover the previous version from device history.',
                  'Cette version remplacera la version actuelle, qui restera disponible dans l’historique local.',
                )}
              </p>
            ) : (
              <label>
                {t('Project name', 'Nom du projet')}
                <input
                  autoFocus
                  required
                  maxLength={78}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
            )}
            {problem && <p role="alert">{problem}</p>}
            <footer>
              <button type="button" className="sb" disabled={busy} onClick={cancel}>
                {t('Cancel', 'Annuler')}
              </button>
              <button className="sb dark" disabled={busy || (!restoring && !name.trim())}>
                {restoring
                  ? t('Restore version', 'Restaurer la version')
                  : t('Create copy', 'Créer la copie')}
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </section>
  )
}
