import { SmallCover } from './ProjectCover'
import type { PreviewLookup } from '../projects/project'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { features } from '../../app/release'
import { foldersOf, folderLabel, type Folder } from './workspaceFolders'
import { restoreToFolder, type RestoreDestination } from './restoreTrash'
import { purgeProjects } from './trashActions'
import { categoryNames } from './projectLibrary'
import { useEffect, useRef, useState } from 'react'
import { FolderClosed, RotateCcw, Trash2, TriangleAlert } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { Summary } from '../projects/model'
import { readTrash, updateTrash, trashedAt, trashTimeKey } from '../projects/projectTrash'
import './workspaceTrash.css'

export function useTrash(workspace: string, notify: (message: string) => void) {
  const { fr, can, enabled } = usePolicy()
  const [ids, set] = useState(() => readTrash(workspace))
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (!e.key || e.key === workspace + '.trash' || e.key.startsWith(trashTimeKey(workspace,''))) set(readTrash(workspace))
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [workspace])
  function change(id: string, restore = false, destination?:RestoreDestination) {
    if (!can('projects.delete')) return
    let next:string[]|undefined
    if(restore&&destination){
      if(!enabled('tool.folders')||!can('projects.write'))return
      const result=restoreToFolder(workspace,id,destination)
      if(result.status!=='restored')throw Error(result.status==='changed'
        ?(fr?'Les dossiers ou la corbeille ont changé. Rouvrez cette boîte de dialogue.':'Folders or Trash changed. Reopen this dialog.')
        :result.status==='rollback'
          ?(fr?'Restauration interrompue. Vérifiez le dossier du projet dans la corbeille.':'Restore interrupted. Check the project’s folder in Trash.')
          :(fr?'Restauration impossible. Vérifiez le stockage local.':'Could not restore. Check local storage.'))
      next=result.ids
      window.dispatchEvent(new Event('studio:folderschange'))
    }else next=updateTrash(workspace,id,restore)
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
  restore: (id: string, destination?:RestoreDestination) => boolean | undefined
  projects: () => void
  language: string
  zone: string
  workspace: string
  save: () => Promise<void>
  removed: (id: string) => void
  active: string
}) {
  const { fr, can, enabled, requireAccess } = usePolicy()
  const t = (en: string, french: string) => (fr ? french : en)
  const back = useRef<HTMLButtonElement>(null)
  const [selection, prompt] = useState<{ kind: 'restore' | 'purge'; items: Summary[]; folders?:Folder[] }>()
  const [destination,aim]=useState('')
  const [,refreshFolderNames]=useState(0)
  useEffect(()=>{
    const refresh=(e:StorageEvent)=>{if(!e.key||e.key===workspace+'.folders')refreshFolderNames(n=>n+1)}
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
  },[workspace])
  const [query, search] = useState('')
  const [format, filter] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const deleting = can('projects.delete')
  const choosingFolder=deleting&&can('projects.write')&&enabled('tool.folders')
  const inspect = features.planner && can('jobs.read')
  const canPurge = deleting && (!features.planner || inspect)
  const begin = useOperation(workspace, deleting, inspect, choosingFolder)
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
    let folders:Folder[]|undefined
    if(kind==='restore'&&choosingFolder){
      try {folders=foldersOf(workspace)}catch{/* Default restore remains available. */}
    }
    aim(folders?.find(f=>f.items.includes(rows[0].id))?.id??'')
    prompt({ kind, items: rows, folders })
  }
  const home=t('My projects','Mes projets')
  const folder = (id: string) => {
    try {
      const folders=foldersOf(workspace)
      return folderLabel(folders,folders.find(f=>f.items.includes(id))?.id??'')||home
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
        guard()
        if(selection.folders&&(!choosingFolder||!requireAccess('tool.folders')))return
        const choice=selection.folders?{expected:selection.folders,folder:destination}:undefined
        if (!readTrash(workspace)?.includes(row.id) || !restore(row.id,choice))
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
              'Projects stay here until you restore or permanently delete them. Restoring returns them to their original folder when available, or another folder you choose. Scheduled posts are unchanged.',
              'Les projets restent ici jusqu’à leur restauration ou suppression définitive. Les projets restaurés retrouvent leur dossier s’il existe encore, ou un autre de votre choix. Les publications planifiées restent inchangées.',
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
          {!!visible.length&&<div className="trash-column-head" aria-hidden="true">
            <span>{t('Name','Nom')}</span><span>{t('Folder','Dossier')}</span>
            <span>{t('Moved to trash','Mis à la corbeille')} ↓</span><span>{t('Last edited','Dernière modification')}</span>
            {deleting&&<span/>}
          </div>}
          <ul>
            {visible.map((v) => (
              <li key={v.id}>
                <div className="trash-name">
                  <SmallCover item={v} workspace={workspace} previewOf={previewOf} />
                  <div>
                    <strong id={'trash-' + v.id}>{v.name}</strong>
                    <small>{v.contentType && categoryNames[v.contentType][Number(fr)]}</small>
                  </div>
                </div>
                <small className="trash-location"><span className="trash-cell-label">{t('Folder','Dossier')} · </span>{folder(v.id)}</small>
                <small className="trash-times">
                  <span><span className="trash-cell-label">{t('Moved to trash', 'Mis à la corbeille')} · </span>
                    {v.moved ? <time className="trashed-at" dateTime={v.moved}>{stamp(v.moved)}</time>
                      : t('Date unavailable','Date indisponible')}
                  </span>
                  <span><span className="trash-cell-label">{t('Last edited', 'Dernière modification')} · </span>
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
                {selection.folders&&choosingFolder ? <label className="trash-destination">
                  <b>{t('Restore to','Restaurer dans')}</b>
                  <select aria-label={t('Restore to','Restaurer dans')} value={destination} disabled={busy}
                    onChange={e=>aim(e.target.value)}>
                    <option value="">{home}</option>
                    {selection.folders.filter(f=>f.id===destination||!/^example[0-3]$/.test(f.id)||f.items.length>0)
                      .map(f=><option key={f.id} value={f.id}>{folderLabel(selection.folders!,f.id)}</option>)}
                  </select>
                </label>:<p>{t('Restore to', 'Restaurer dans')} · <b>{folder(selection.items[0].id)}</b></p>}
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
                disabled={busy || !!error || !deleting || (!!selection.folders&&!choosingFolder)}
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
