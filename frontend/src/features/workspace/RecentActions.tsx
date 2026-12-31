import { formatInfo } from '../projects/formats'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  Copy,
  Download,
  Ellipsis,
  FolderOpen,
  Info,
  LayoutTemplate,
  Pencil,
  Trash2,
} from 'lucide-react'
import { ownerScope } from '../../adapters/ownerScope'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { Dialog } from '../../ui/UI'
import { copyDoc } from '../catalog/personalTemplate'
import { canReuseLayers, layerAccessKeys } from '../creative/access'
import { request } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { categoryNames, type LibraryItem } from './projectLibrary'
import './recentActions.css'

type Action = 'rename' | 'copy' | 'starter' | 'details' | 'trash'
export type ProjectOperations = {
  workspace: string
  save: () => Promise<void>
  bookmark: (id: string) => void
  renamed: (row: Summary) => void
  notify: (message: string) => void
  remove?: (id: string) => void
  show: (id: string) => void
  toggle: (id: string) => void
}
export function RecentActions({
  item,
  cover,
  starred,
  workspace,
  save,
  bookmark,
  renamed,
  remove,
  notify,
  show,
  toggle,
}: ProjectOperations & { item: LibraryItem; starred: boolean; cover: ReactNode }) {
  const rights = usePolicy(),
    { fr } = rights
  const t = (en: string, french: string) => (fr ? french : en)
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [action, choose] = useState<Action>()
  const [name, setName] = useState('')
  const [language, setLanguage] = useState(fr ? 'fr' : 'en')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const begin = useOperation(
    workspace,
    item.id,
    rights.plan,
    rights.matrix,
    rights.licences,
    rights.can('projects.write'),
    rights.can('projects.read'),
    rights.can('projects.delete'),
    rights.can('assets.read'),
  )
  const writable = !item.document && rights.can('projects.write')
  const copyable = writable && rights.can('assets.read')
  const title = {
    rename: t('Rename project', 'Renommer le projet'),
    copy: t('Duplicate a project', 'Dupliquer un projet'),
    starter: t('Save as a starter', 'Enregistrer comme modèle'),
    trash: t('Move project to trash?', 'Placer le projet dans la corbeille ?'),
    details: t('Project details', 'Détails du projet'),
  }
  const submit = {
    rename: t('Save changes', 'Enregistrer les modifications'),
    copy: t('Create copy', 'Créer une copie'),
    starter: t('Save starter', 'Enregistrer le modèle'),
    trash: t('Move to trash', 'Placer dans la corbeille'),
    details: t('Open project', 'Ouvrir le projet'),
  }
  function dismiss() {
    setMenu(false)
    choose(undefined)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (!menu) return
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setMenu(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [menu])
  function open(next: Action) {
    setMenu(false)
    warn('')
    setName(next === 'copy' ? item.name.slice(0, 68) + t(' (copy)', ' (copie)') : item.name)
    choose(next)
  }
  const invalid = !name.trim() || /[\u0000-\u001f\u007f]/.test(name)
  async function run(intent: Action | 'export') {
    if (busy) return
    if (intent === 'details') {
      dismiss()
      show(item.id)
      return
    }
    if (intent !== 'export' && intent !== 'trash' && invalid) return
    const guard = begin()
    wait(true)
    warn('')
    try {
      await save()
      guard()
      if (intent === 'trash') {
        remove?.(item.id)
        dismiss()
        return
      }
      const source = await request<Project>('/' + encodeURIComponent(item.id))
      guard()
      if (source.id !== item.id || source.revision !== item.revision)
        throw Error(
          t(
            'This project changed. Refresh before continuing.',
            'Ce projet a changé. Actualisez avant de continuer.',
          ),
        )
      if (intent === 'export') {
        if (!rights.exportable('json', source.pages.length))
          throw Error(t('Export unavailable for this plan.', 'Export indisponible pour cette offre.'))
        const { downloadBackup } = await import('../projects/portable')
        guard()
        await downloadBackup(source)
        dismiss()
        return
      }
      if (!writable) return
      const { privateDesign, rekey } = await import('../projects/verso')
      guard()
      const restricted = privateDesign(source)
      if (restricted && !ownerScope(workspace))
        throw Error(t('Private workspace required.', 'Espace privé requis.'))
      let doc = source
      if (intent !== 'rename') {
        const layers = source.pages.flatMap((page) => page.layers ?? [])
        if (
          !copyable ||
          source.pages.length > rights.projectLimit(source) ||
          !canReuseLayers(layers, rights) ||
          !layerAccessKeys(layers).every((key) => rights.enabled(key)) ||
          (intent === 'starter' && !rights.enabled('tool.templates'))
        )
          throw Error(
            t('Check project and asset permissions.', 'Vérifiez les droits du projet et des médias.'),
          )
        doc = rekey(copyDoc(source))
        if (intent === 'starter') doc.locale = language === 'fr' ? 'fr' : 'en'
      }
      const row = await request<Summary>('/' + encodeURIComponent(doc.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...doc,
          name: name.trim(),
          ...(restricted ? { ownerRestricted: true } : {}),
        }),
      })
      guard()
      if (row.id !== doc.id) throw Error(t('Unexpected save response.', 'Réponse inattendue.'))
      if (intent === 'rename') renamed(row)
      if (intent === 'starter') bookmark(row.id)
      window.dispatchEvent(new Event('studio:projectschange'))
      dismiss()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        if (intent === 'export') notify((e as Error).message)
        else warn((e as Error).message)
      }
    } finally {
      wait(false)
    }
  }
  return (
    <div
      className="recent-options"
      ref={root}
      onKeyDown={(e) => {
        if (menu && e.key === 'Escape') {
          e.stopPropagation()
          dismiss()
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="home-more"
        aria-expanded={menu}
        aria-label={t('Options for ', 'Options pour ') + item.name}
        onClick={() => setMenu(!menu)}
      >
        <Ellipsis size={17} />
      </button>
      {menu && (
        <div className="recent-actions" role="group" aria-label={item.name}>
          <button
            onClick={() => {
              dismiss()
              show(item.id)
            }}
          >
            <FolderOpen />
            {submit.details}
          </button>
          {writable && (
            <button onClick={() => open('rename')}>
              <Pencil />
              {t('Rename', 'Renommer')}
            </button>
          )}
          {copyable && (
            <button onClick={() => open('copy')}>
              <Copy />
              {t('Duplicate', 'Dupliquer')}
            </button>
          )}
          <button
            onClick={() => {
              toggle(item.id)
              dismiss()
            }}
          >
            <Bookmark />
            {starred
              ? t('Remove favourite', 'Retirer des favoris')
              : t('Add favourite', 'Ajouter aux favoris')}
          </button>
          {copyable && rights.enabled('tool.templates') && (
            <button onClick={() => open('starter')}>
              <LayoutTemplate />
              {t('Save as starter', 'Enregistrer comme modèle')}
            </button>
          )}
          {!item.document && (
            <button disabled={busy} onClick={() => void run('export')}>
              <Download />
              {t('Export .verso', 'Exporter .verso')}
            </button>
          )}
          <button onClick={() => open('details')}>
            <Info />
            {title.details}
          </button>
          {!item.document && remove && rights.can('projects.delete') && (
            <button className="recent-danger" onClick={() => open('trash')}>
              <Trash2 />
              {submit.trash}
            </button>
          )}
        </div>
      )}
      {action && (
        <Dialog
          width={action === 'starter' ? 500 : 454}
          title={title[action]}
          closeLabel={t('Close', 'Fermer')}
          close={() => {
            if (!busy) dismiss()
          }}
          onEscape={() => {
            if (!busy) dismiss()
          }}
        >
          <form
            className="recent-form"
            data-project-action={action}
            onSubmit={(e) => {
              e.preventDefault()
              void run(action)
            }}
          >
            {action !== 'rename' && (
              <div className="recent-summary">
                <span className="recent-cover">{cover}</span>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {categoryNames[item.contentType][Number(fr)]}
                    {item.format ? ' · ' + formatInfo(item.format).slice(0, 2).join(' × ') + ' px' : ''}
                  </small>
                </div>
              </div>
            )}
            {action === 'details' || action === 'trash' ? (
              <>
                {action === 'trash' ? (
                  <p>
                    {t(
                      'You can restore this project from Trash. Scheduled posts are unchanged.',
                      'Ce projet pourra être restauré. Les publications planifiées restent inchangées.',
                    )}
                  </p>
                ) : (
                  <p>
                    {t('Revision', 'Révision')} {item.revision}
                    <br />
                    {new Date(item.updated).toLocaleString(fr ? 'fr-FR' : 'en-GB')}
                  </p>
                )}
              </>
            ) : (
              <>
                <label>
                  {action === 'starter'
                    ? t('Starter name', 'Nom du modèle')
                    : t('Project name', 'Nom du projet')}
                  <input
                    autoFocus
                    required
                    maxLength={78}
                    value={name}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setName(e.target.value)}
                    disabled={busy}
                  />
                </label>
                {action === 'starter' && (
                  <>
                    <label>
                      {t('Language', 'Langue')}
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        disabled={busy}
                      >
                        <option value="en">English</option>
                        <option value="fr">Français</option>
                      </select>
                    </label>
                    <p>
                      {t(
                        'Each use creates a separate editable project. Your original stays unchanged.',
                        'Chaque utilisation crée un projet modifiable distinct. Votre original reste inchangé.',
                      )}
                    </p>
                  </>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <footer>
              <button className="sb" type="button" disabled={busy} onClick={dismiss}>
                {t('Cancel', 'Annuler')}
              </button>
              {action === 'details' && copyable && (
                <button className="sb" type="button" onClick={() => open('copy')}>
                  {t('Duplicate', 'Dupliquer')}
                </button>
              )}
              <button
                className="sb dark"
                type="submit"
                disabled={busy || (!['details', 'trash'].includes(action) && invalid)}
              >
                {submit[action]}
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </div>
  )
}
