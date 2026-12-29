import { useEffect, useRef, useState } from 'react'
import { FolderClosed, RotateCcw, Trash2 } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { Summary } from '../projects/model'
import { readTrash, updateTrash } from '../projects/projectTrash'
import './workspaceTrash.css'

export function useTrash(workspace: string, notify: (message: string) => void) {
  const { fr, can } = usePolicy()
  const [ids, set] = useState(() => readTrash(workspace))
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (!e.key || e.key === workspace + '.trash') set(readTrash(workspace))
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [workspace])
  function change(id: string, restore = false) {
    if (!can('projects.delete')) return
    const next = updateTrash(workspace, id, restore)
    if (!next) {
      notify(fr ? 'Impossible de modifier la corbeille. Vérifiez le stockage local.' :
        'Could not update Trash. Check the storage available on this device.')
      return
    }
    set(next)
    notify(restore ? (fr ? 'Projet restauré dans Mes projets.' : 'Project restored to My projects.') :
      (fr ? 'Projet placé dans la corbeille.' : 'Project moved to Trash.'))
  }
  return { trash: ids ?? [], available: !!ids, change }
}

export function WorkspaceTrash({ items, available, restore, projects, language, zone }: {
  items: Summary[]
  available: boolean
  restore: (id: string) => void
  projects: () => void
  language: string
  zone: string
}) {
  const { fr, can } = usePolicy()
  const back = useRef<HTMLButtonElement>(null)
  const t = (en: string, french: string) => fr ? french : en
  const projectLink = <button type="button" className="sb" ref={back} onClick={projects}>
    <FolderClosed size={17} /> {t('Open My projects', 'Ouvrir les projets')}
  </button>
  return <section className="ws-trash" aria-labelledby="ws-trash-name">
    <header className="sx">
      <h1 id="ws-trash-name">{t('Trash', 'Corbeille')}</h1>
      <span className="spacer"/>
      {items.length > 0 && projectLink}
    </header>
    {!items.length ? <div className="ws-empty">
      <Trash2 aria-hidden size={32}/>
      <h2>{available ? t('Trash is empty', 'La corbeille est vide') : t('Trash unavailable', 'Corbeille indisponible')}</h2>
      {!available ? <p role="alert">{t('Check local storage on this device.', 'Vérifiez le stockage local sur cet appareil.')}</p>
      : can('projects.delete') && <p>{t(
        'In My projects, open a project’s menu and choose “Move to Trash”. Restore it here to keep working.',
        'Dans Mes projets, ouvrez les options d’une création enregistrée et choisissez « Placer dans la corbeille ». Vous pourrez la restaurer ici.'
      )}</p>}
      {projectLink}
    </div> : <>
      <p>{t(
        'These projects are hidden on this device. Restoring a project returns it to My projects with its saved edits. Scheduled posts are unchanged.',
        'Ces créations sont masquées dans les projets de cet espace sur cet appareil. La restauration conserve les modifications enregistrées. Les publications planifiées restent inchangées.'
      )}</p>
      <ul>
        {items.map(v => <li key={v.id}>
          <div>
            <strong id={'trash-' + v.id}>{v.name}</strong>
            <small>{t('Last edited', 'Dernière modification')} · <time dateTime={v.updated}>
              {new Date(v.updated).toLocaleString(language, { dateStyle:'medium', timeStyle:'short', timeZone:zone })}
            </time></small>
          </div>
          {can('projects.delete') && <button type="button" className="sb" aria-describedby={'trash-' + v.id}
            onClick={() => {
              restore(v.id)
              requestAnimationFrame(() => back.current?.focus({ preventScroll: true }))
            }}>
            <RotateCcw size={16}/>{t('Restore', 'Restaurer')}
          </button>}
        </li>)}
      </ul>
    </>}
  </section>
}
