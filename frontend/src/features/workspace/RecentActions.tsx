import { ActionIcon } from '../../ui/ActionIcon'
import { formatInfo } from '../projects/formats'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  Copy,
  Download,
  Ellipsis,
  Eye,
  FolderOpen,
  FolderInput,
  Info,
  LayoutTemplate,
  Link2,
  Pencil,
  Trash2,
} from 'lucide-react'
import {ReadOnlyProject} from './ReadOnlyProject'
import { prepareProject } from './projectReuse'
import { ProjectDetails } from './ProjectDetails'
import {CampaignSource} from '../campaign/CampaignSource'
import {browserDrafts} from '../../adapters/platform'
import { foldersOf, storeFolders, folderLabel, type Folder } from './workspaceFolders'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { Dialog } from '../../ui/UI'
import { request } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { categoryNames, type LibraryItem } from './projectLibrary'
import './recentActions.css'

export type Action = 'rename' | 'copy' | 'starter' | 'details' | 'trash'
export type ProjectOperations = {
  historyOf: (item: LibraryItem) => void
  locate: (folder: string) => void
  workspace: string
  save: () => Promise<void>
  bookmark: (id: string) => void
  renamed: (row: Summary) => void
  notify: (message: string) => void
  remove?: (id: string) => void
  show: (id: string, kind?: NonNullable<LibraryItem['document']>['kind']) => void
  toggle: (id: string) => void
}
export function RecentActions({
  item,
  cover,
  historyOf,
  locate,
  shelf,
  done,
  starred,
  workspace,
  save,
  bookmark,
  renamed,
  remove,
  notify,
  show,
  toggle,
}: ProjectOperations & {
  item: LibraryItem
  starred: boolean
  cover: ReactNode
  shelf?: {saved:boolean;move:()=>void}
  done?: () => void
}) {
  const rights = usePolicy(),
    { fr } = rights
  const t = (en: string, french: string) => (fr ? french : en)
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [viewOnly,view]=useState(false)
  const [campaign,campaignOpen]=useState(false)
  const [action, choose] = useState<Action>()
  const [name, setName] = useState('')
  const [language, setLanguage] = useState(fr ? 'fr' : 'en')
  const [replacePhotos, replaceStarterPhotos] = useState(false)
  const [destination, aim] = useState('')
  const [openAfter, after] = useState(false)
  const [folders, setFolders] = useState<Folder[]>([])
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
    rights.can('articles.write'), rights.can('jobs.write'),
  )
  const writable = item.document
    ? rights.can('articles.write') || rights.can('jobs.write')
    : !!item.updated && rights.can('projects.write')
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
    done?.()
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
    try {
      setFolders(foldersOf(workspace))
    } catch {
      setFolders([])
    }
    aim('')
    after(false)
    replaceStarterPhotos(false)
    setMenu(false)
    warn('')
    setName(next === 'copy' ? item.name.slice(0, 68) + t(' (copy)', ' (copie)') : item.name)
    choose(next)
  }
  const invalid = !name.trim() || /[\u0000-\u001f\u007f]/.test(name)
  function saveFolder(id:string) {
    if (!destination) return
    try {
      if (
        !storeFolders(
          workspace,
          folders,
          folders.map((f) => (f.id === destination ? { ...f, items: [...f.items, id] } : f)),
        )
      )
        throw Error()
      window.dispatchEvent(new Event('studio:folderschange'))
    } catch {
      notify(
        t(
          'Copy saved in My projects. Folder unavailable.',
          'Copie dans Mes projets. Dossier indisponible.',
        ),
      )
    }
  }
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
      if (intent === 'copy' && destination && !folders.some((f) => f.id === destination)) return
      if (item.document) {
        if (intent==='starter' || !rights.can('projects.read') || (intent==='copy' && !copyable)
          || (intent==='rename' && !writable)) return
        const { writingAction } = await import('./writingActions')
        guard()
        const id = await writingAction(item,intent,name,guard,fr)
        if (id && intent==='copy') saveFolder(id)
        dismiss()
        if (id && openAfter && intent==='copy') show(id,item.document.kind)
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
      if(intent==='copy'||intent==='starter'){
        if(!copyable)return
        const {independentCopy}=await import('../projects/independentCopy')
        const row=await independentCopy(source,rights,'',guard,doc=>request<Summary>('/'+encodeURIComponent(doc.id),{
          method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({
            ...doc,name:name.trim(),locale:intent==='starter'?(language==='fr'?'fr':'en'):doc.locale,
          })
        }),intent,intent==='starter'&&replacePhotos)
        guard()
        if(intent==='starter')bookmark(row.id)
        else saveFolder(row.id)
        window.dispatchEvent(new Event('studio:projectschange'))
        dismiss()
        if(intent==='copy'&&openAfter)show(row.id)
        return
      }
      const doc = await prepareProject(source, workspace, rights, intent)
      guard()
      const row = await request<Summary>('/' + encodeURIComponent(doc.id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...doc,
          name: name.trim(),
        }),
      })
      guard()
      if (row.id !== doc.id) throw Error(t('Unexpected save response.', 'Réponse inattendue.'))
      if (intent === 'rename') renamed(row)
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
  const commands = <>
    <button
      onClick={() => {
        dismiss()
        show(item.id)
      }}
    >
      <ActionIcon icon={FolderOpen}/>
      {submit.details}
    </button>
    {!item.document&&item.updated&&rights.can('projects.read')&&<button onClick={()=>{setMenu(false);view(true)}}>
      <ActionIcon icon={Eye} tone="diagram"/>{t('View only','Lecture seule')}
    </button>}
    {writable && (!item.document || item.document.status === 'draft') && (
      <button onClick={() => open('rename')}>
        <ActionIcon icon={Pencil}/>
        {t('Rename', 'Renommer')}
      </button>
    )}
    {copyable && (
      <button onClick={() => open('copy')}>
        <ActionIcon icon={Copy}/>
        {shelf?t('Duplicate project','Dupliquer le projet'):t('Duplicate', 'Dupliquer')}
      </button>
    )}
    {item.updated && <button
      onClick={() => {
        toggle(item.id)
        dismiss()
      }}
    >
      <ActionIcon icon={Bookmark}/>
      {starred
        ? t(shelf?'Remove from favourites':'Remove favourite', 'Retirer des favoris')
        : t(shelf?'Add to favourites':'Add favourite', 'Ajouter aux favoris')}
    </button>}
    {shelf && rights.enabled('tool.folders') && (
      <button data-access="tool.folders" onClick={shelf.move}>
        <ActionIcon icon={FolderInput}/>{t('Move to folder','Déplacer vers un dossier')}
      </button>
    )}
    {shelf && !item.document && rights.enabled('tool.templates') && (
      <button onClick={()=>{bookmark(item.id);dismiss()}}>
        <Bookmark fill={shelf.saved?'currentColor':'none'}/>
        {shelf.saved?t('Remove from saved','Retirer des modèles'):t('Save as template','Enregistrer comme modèle')}
      </button>
    )}
    {!item.document && copyable && rights.enabled('tool.templates') && (
      <button onClick={() => open('starter')}>
        <ActionIcon icon={LayoutTemplate}/>
        {t('Save as starter', 'Enregistrer comme modèle')}
      </button>
    )}
    {item.updated && rights.can('projects.read') && (
      <button disabled={busy} onClick={() => void run('export')}>
        <ActionIcon icon={Download}/>
        {t('Export .verso', 'Exporter .verso')}
      </button>
    )}
    {!browserDrafts && !!item.updated && item.contentType!=='mockup' && rights.can('projects.read') &&
      <button onClick={()=>{setMenu(false);campaignOpen(true)}}><ActionIcon icon={Link2}/>{t('Controlled sources','Sources contrôlées')}</button>}
    <button onClick={() => open('details')}>
      <ActionIcon icon={Info} tone="slate"/>
      {title.details}
    </button>
    {!item.document && !!item.updated && remove && rights.can('projects.delete') && (
      <button className="recent-danger" onClick={() => shelf ? remove(item.id) : open('trash')}>
        <Trash2 />
        {shelf ? t('Move to Trash','Placer dans la corbeille') : submit.trash}
      </button>
    )}
  </>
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
      {!shelf && (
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
      )}
      {menu && (
        <div className="recent-actions" role="group" aria-label={item.name}>
          {commands}
        </div>
      )}
      {viewOnly&&rights.can('projects.read')&&<ReadOnlyProject key={workspace+item.id+item.revision}
        workspace={workspace} item={item} close={()=>{view(false);dismiss()}}
        duplicate={()=>{view(false);open('copy');after(true)}}/>}
      {campaign&&rights.can('projects.read')&&<CampaignSource key={workspace+item.id} workspace={workspace} projectId={item.document?.id??item.id} document={!!item.document}
        close={()=>{campaignOpen(false);dismiss()}}/>}
      {shelf && !action && !viewOnly && !campaign && (
        <Dialog title={item.name} width={480} closeLabel={t('Close','Fermer')} close={dismiss}>
          <fieldset className="library-commands" disabled={busy}>{commands}</fieldset>
        </Dialog>
      )}
      {action && (
        <Dialog
          width={action === 'details' ? 740 : action === 'starter' ? 500 : 490}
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
            {action !== 'rename' && action !== 'details' && (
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
                  <ProjectDetails key={workspace+':'+item.id+':'+item.revision}
                    item={item} cover={cover} fr={fr}
                    folder={folders.find((f) => f.items.includes(item.id))?.name ?? t('My projects', 'Mes projets')}
                    rename={writable&&(!item.document||item.document.status==='draft')?()=>open('rename'):undefined}
                    history={!item.document&&rights.can('revisions.read')?()=>{dismiss();historyOf(item)}:undefined}
                  />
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
                    maxLength={item.document ? 300 : 78}
                    value={name}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setName(e.target.value)}
                    disabled={busy}
                  />
                </label>
                {action === 'copy' && (
                  <>
                    <label>
                      {t('Save in', 'Enregistrer dans')}
                      <select value={destination} onChange={(e) => aim(e.target.value)}>
                        <option value="">{t('My projects', 'Mes projets')}</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {folderLabel(folders,f.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="open-copy">
                      <input
                        type="checkbox"
                        checked={openAfter}
                        onChange={(e) => after(e.target.checked)}
                      />
                      {t('Open the new copy', 'Ouvrir la nouvelle copie')}
                    </label>
                    <small>
                      {t(
                        'Schedules and approval jobs stay with the original.',
                        'La planification et les validations restent sur le projet original.',
                      )}
                    </small>
                  </>
                )}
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
                    <label className="open-copy">
                      <input type="checkbox" checked={replacePhotos} disabled={busy}
                        onChange={e=>replaceStarterPhotos(e.target.checked)}/>
                      {t('Replace unlocked photos with placeholders','Remplacer les photos non verrouillées par des emplacements')}
                    </label>
                    {replacePhotos&&<small>{t('Photo frames stay editable; locked images and brand logos stay unchanged.','Les cadres photo restent modifiables ; images verrouillées et logos restent intacts.')}</small>}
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
              {action === 'details' && (
                <button
                  type="button"
                  className="sb"
                  onClick={() => {
                    dismiss()
                    locate(folders.find((f) => f.items.includes(item.id))?.id ?? '')
                  }}
                >
                  {t('Show in folder', 'Afficher dans le dossier')}
                </button>
              )}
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
