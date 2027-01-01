import { SmallCover } from './ProjectCover'
import type { PreviewLookup } from '../projects/project'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { features } from '../../app/release'
import { foldersOf } from './workspaceFolders'
import { purgeProjects } from './trashActions'
import { categoryNames } from './projectLibrary'
import { useEffect, useRef, useState } from 'react'
import { FolderClosed, RotateCcw, Trash2, TriangleAlert } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { Summary } from '../projects/model'
import { readTrash, updateTrash, trashedAt, trashTimeKey } from '../projects/projectTrash'
import './workspaceTrash.css'

export function useTrash(workspace: string, notify: (message: string) => void) {
  const { fr, can } = usePolicy()
  const [ids, set] = useState(() => readTrash(workspace))
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (!e.key || e.key === workspace + '.trash' || e.key.startsWith(trashTimeKey(workspace,''))) set(readTrash(workspace))
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [workspace])
  function change(id: string, restore = false) {
    if (!can('projects.delete')) return
    const next = updateTrash(workspace, id, restore)
    if (!next) {
      notify(
        fr
          ? 'Impossible de modifier la corbeille. Vérifiez le stockage local.'
          : 'Could not update Trash. Check the storage available on this device.',
      )
      return
    }
    set(next)
    notify(
      restore
        ? fr
          ? 'Projet restauré dans Mes projets.'
          : 'Project restored to My projects.'
        : fr
          ? 'Projet placé dans la corbeille.'
          : 'Project moved to Trash.',
    )
    return true
  }
  return { trash: ids ?? [], available: !!ids, change }
}

export function WorkspaceTrash({
  items,
  available,
  restore,
  projects,
  language,
  zone,
  workspace,
  save,
  removed,
  active,
  previewOf,
}: {
  previewOf?: PreviewLookup
  items: Summary[]
  available: boolean
  restore: (id: string) => boolean | undefined
  projects: () => void
  language: string
  zone: string
  workspace: string
  save: () => Promise<void>
  removed: (id: string) => void
  active: string
}) {
  const { fr, can } = usePolicy()
  const t = (en: string, french: string) => (fr ? french : en)
  const back = useRef<HTMLButtonElement>(null)
  const [selection, prompt] = useState<{ kind: 'restore' | 'purge'; items: Summary[] }>()
  const [query, search] = useState('')
  const [format, filter] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const deleting = can('projects.delete')
  const inspect = features.planner && can('jobs.read')
  const canPurge = deleting && (!features.planner || inspect)
  const begin = useOperation(workspace, deleting, inspect)
  const stamp = (iso:string) => new Date(iso).toLocaleString(language, {
    dateStyle:'medium', timeStyle:'short', timeZone:zone,
  })
  const visible = items.filter(
    (p) =>
      (!format || p.contentType === format) &&
      p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  ).map(item=>({...item,moved:trashedAt(workspace,item.id)}))
   .sort((a,b)=>(b.moved??'').localeCompare(a.moved??''))
  const ask = (kind: 'restore' | 'purge', rows: Summary[]) => {
    warn('')
    prompt({ kind, items: rows })
  }
  const folder = (id: string) => {
    try {
      return (
        foldersOf(workspace).find((f) => f.items.includes(id))?.name || t('My projects', 'Mes projets')
      )
    } catch {
      return t('Folder unavailable', 'Dossier indisponible')
    }
  }
  const submit = async () => {
    if (!selection || busy || !deleting || (selection.kind === 'purge' && !canPurge)) return
    const guard = begin()
    wait(true)
    warn('')
    const deleted: string[] = []
    try {
      if (selection.kind === 'restore') {
        const row = selection.items[0]
        if (!readTrash(workspace)?.includes(row.id) || !restore(row.id))
          throw Error(t('Could not restore this project.', 'Restauration impossible.'))
      } else {
        await save()
        guard()
        await purgeProjects(
          workspace,
          selection.items,
          guard,
          inspect,
          (id) => {
            deleted.push(id)
            removed(id)
          },
          fr,
        )
      }
      prompt(undefined)
      requestAnimationFrame(() => back.current?.focus({ preventScroll: true }))
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        warn(
          (deleted.length
            ? t(
                'Some items were removed. Check Trash. ',
                'Certains projets ont été supprimés. Vérifiez la corbeille. ',
              )
            : '') + (e as Error).message,
        )
    } finally {
      wait(false)
      if (deleted.length) {
        window.dispatchEvent(new Event('studio:projectschange'))
        if (deleted.includes(active)) location.reload()
      }
    }
  }
  const projectLink = (
    <button type="button" className="sb" ref={back} onClick={projects}>
      <FolderClosed size={17} />
      {t('Open My projects', 'Ouvrir les projets')}
    </button>
  )
  const recovering = selection?.kind === 'restore'
  const restoreTitle = t('Restore project', 'Restaurer le projet')
  const removeTitle = t('Delete permanently', 'Supprimer définitivement')
  return (
    <section className="ws-trash" aria-labelledby="ws-trash-name">
      <header className="sx">
        <h1 id="ws-trash-name">{t('Trash', 'Corbeille')}</h1>
        <span className="spacer" />
        {!!items.length && projectLink}
        {!!items.length && canPurge && (
          <button type="button" className="sb" onClick={() => ask('purge', items)}>
            <Trash2 size={16} />
            {t('Empty trash', 'Vider la corbeille')}
          </button>
        )}
      </header>
      {!items.length ? (
        <div className="ws-empty">
          <Trash2 aria-hidden size={32} />
          <h2>
            {available
              ? t('Trash is empty', 'La corbeille est vide')
              : t('Trash unavailable', 'Corbeille indisponible')}
          </h2>
          {!available ? (
            <p role="alert">
              {t('Check local storage on this device.', 'Vérifiez le stockage local sur cet appareil.')}
            </p>
          ) : (
            <p>
              {t(
                'Projects moved to Trash on this device will appear here.',
                'Les projets placés dans la corbeille sur cet appareil apparaîtront ici.',
              )}
            </p>
          )}
          {projectLink}
        </div>
      ) : (
        <>
          <p>
            {t(
              'Projects stay here until you restore or permanently delete them. Restoring returns them to their original folder when available. Scheduled posts are unchanged.',
              'Les projets restent ici jusqu’à leur restauration ou suppression définitive. Les projets restaurés retrouvent leur dossier s’il existe encore. Les publications planifiées restent inchangées.',
            )}
          </p>
          <div className="trash-filter">
            <input
              type="search"
              aria-label={t('Search trash', 'Rechercher dans la corbeille')}
              placeholder={t('Search trash', 'Rechercher dans la corbeille')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="Format" value={format} onChange={(e) => filter(e.target.value)}>
              <option value="">{t('All formats', 'Tous les formats')}</option>
              {Array.from(new Set(items.map((item) => item.contentType))).map(
                (k) =>
                  k && (
                    <option key={k} value={k}>
                      {categoryNames[k][Number(fr)]}
                    </option>
                  ),
              )}
            </select>
            <span>
              {visible.length} / {items.length}
            </span>
          </div>
          {!visible.length && (
            <button
              className="sb"
              onClick={() => {
                filter('')
                search('')
              }}
            >
              {t('No matches · Clear filters', 'Aucun résultat · Effacer les filtres')}
            </button>
          )}
          <ul>
            {visible.map((v) => (
              <li key={v.id}>
                <SmallCover item={v} workspace={workspace} previewOf={previewOf} />
                <div>
                  <strong id={'trash-' + v.id}>{v.name}</strong>
                  <small>
                    {v.contentType && categoryNames[v.contentType][Number(fr)]} · {folder(v.id)}
                  </small>
                </div>
                <small className="trash-times">
                  <span>{t('Moved to trash', 'Mis à la corbeille')} ·{' '}
                    {v.moved ? <time className="trashed-at" dateTime={v.moved}>{stamp(v.moved)}</time>
                      : t('Date unavailable','Date indisponible')}
                  </span>
                  <span>{t('Last edited', 'Dernière modification')} ·{' '}
                    <time className="last-edited" dateTime={v.updated}>{stamp(v.updated)}</time>
                  </span>
                </small>
                {deleting && (
                  <div className="trash-tools">
                    <button
                      type="button"
                      className="sb"
                      aria-describedby={'trash-' + v.id}
                      onClick={() => ask('restore', [v])}
                    >
                      <RotateCcw size={16} />
                      {t('Restore', 'Restaurer')}
                    </button>
                    <button
                      type="button"
                      className="sb"
                      disabled={!canPurge}
                      aria-label={removeTitle + ': ' + v.name}
                      onClick={() => ask('purge', [v])}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {selection && (
        <Dialog
          width={506}
          title={recovering ? restoreTitle : removeTitle + '?'}
          closeLabel={t('Close', 'Fermer')}
          close={() => {
            if (!busy) prompt(undefined)
          }}
          onEscape={() => {
            if (!busy) prompt(undefined)
          }}
        >
          <div className="trash-confirm">
            <div>
              {selection.items.map((item) => (
                <strong key={item.id}>
                  <SmallCover item={item} workspace={workspace} previewOf={previewOf} />
                  {item.name}
                </strong>
              ))}
            </div>
            {recovering ? (
              <>
                <p>
                  {t('Restore to', 'Restaurer dans')} · <b>{folder(selection.items[0].id)}</b>
                </p>
                <p>
                  {t(
                    'Your saved edits and linked media will be available again.',
                    'Vous retrouverez vos modifications et les médias liés.',
                  )}
                </p>
              </>
            ) : (
              <>
                <p>
                  {selection.items.length === 1
                    ? t('This project will be deleted permanently, including any synced copies. Media library files stay available.','Ce projet sera supprimé définitivement, y compris les copies synchronisées. Les fichiers de la médiathèque seront conservés.')
                    : t('These projects will be deleted permanently, including any synced copies. Media library files stay available.','Ces projets seront supprimés définitivement, y compris les copies synchronisées. Les fichiers de la médiathèque seront conservés.')}
                </p>
                <p className="purge-warning">
                  <TriangleAlert size={17} aria-hidden />
                  {t('This cannot be undone.','Cette action est irréversible.')}
                </p>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <footer>
              <button type="button" className="sb" disabled={busy} onClick={() => prompt(undefined)}>
                {t('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                className={'sb dark ' + selection.kind}
                disabled={busy || !!error || !deleting}
                onClick={() => void submit()}
              >
                {recovering ? restoreTitle : removeTitle}
              </button>
            </footer>
          </div>
        </Dialog>
      )}
    </section>
  )
}
