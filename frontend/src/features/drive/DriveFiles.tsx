import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUp,
  ChevronRight,
  Cloud,
  CloudUpload,
  Download,
  FileJson,
  FileMusic,
  FileVideo,
  Folder,
  FolderInput,
  FolderPlus,
  Image as Picture,
  Pencil,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react'
import type { Project, Summary } from '../projects/model'
import { usePolicy } from '../../app/Policy'
import { localNamespace, saveBlob, studioFetch } from '../../adapters/platform'
import {
  projectLimit,
  projectMime,
  packageMime,
  draftMime,
  driveDigest,
  localOriginalName,
  originalLimit,
  originalTypes,
  validDriveName,
  validEntry,
  type DriveEntry,
  type Listing,
} from './driveDraft'
import type { DrivePhoto } from './drivePhotos'
import { parseVersion, syncFolder } from './driveVersions'
import { openSnapshot, snapshot, mediaProblem } from './drivePackage'
import { collectParts, publishParts, mediaFolder } from './driveParts'
import { restoreMedia } from './driveMedia'
import './driveFiles.css'

type Props = {
  fr: boolean
  workspace: string
  close: () => void
  save: () => Promise<void>
  canWrite: boolean
}
type Action = 'folder' | 'rename' | 'move' | 'draft' | 'original' | 'restore'
type Form = { action: Action; item?: DriveEntry }
const query = (params: Record<string, string>) => '?' + new URLSearchParams(params).toString()
const bytes = (size: number) =>
  size < 1024
    ? size + ' B'
    : size < 1048576
      ? Math.ceil(size / 1024) + ' KiB'
      : (size / 1048576).toFixed(1) + ' MiB'
const writable = (mime: string) => projectMime(mime) || Object.hasOwn(originalTypes, mime)
const folderId = (route: DriveEntry[]) => route.at(-1)?.id || ''
const canPick = (item: DriveEntry, route: DriveEntry[]) =>
  item.folder && !route.some((p) => p.id === item.id)
class DriveFailure extends Error {}

export function DriveFiles({ fr, workspace, close, save, canWrite }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const policy = usePolicy()
  const dialog = useRef<HTMLDialogElement>(null)
  const scope = useRef(localNamespace())
  const [path, setPath] = useState<DriveEntry[]>([])
  const [entries, show] = useState<DriveEntry[]>([])
  const [form, edit] = useState<Form>()
  const [returnPath, back] = useState<DriveEntry[]>([])
  const [title, name] = useState('')
  const [drafts, list] = useState<Summary[]>([])
  const [selected, select] = useState('')
  const [original, pick] = useState<File>()
  const [photos, setPhotos] = useState<DrivePhoto[]>()
  const selectedPhoto = photos?.find((photo) => photo.file === original)
  const [toLibrary, setToLibrary] = useState(false)
  const [confirmed, agree] = useState(false)
  const [message, status] = useState('')
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const scroller = useRef<HTMLDivElement>(null)
  const action = form?.action
  const moving = action === 'move'
  const item = form?.item
  const restoreDraft = action === 'restore' && !!item && projectMime(item.mime)
  const current = folderId(path)
  const parent = path.at(-1)
  const chosen = drafts.find((d) => d.id === selected)
  const draftWrite = canWrite && policy.can('projects.write')
  const canImportPhoto = action === 'restore' && draftWrite && !!item && item.size <= 20 * 1024 * 1024 &&
    ['image/jpeg', 'image/png', 'image/webp'].includes(item.mime)
  const place = parent?.name || workspace
  const text = title.trim()
  const contextChanged = t('Reopen your workspace to continue.', 'Rouvrez votre espace pour continuer.')
  const generic = t(
    'Could not confirm this action. Refresh to check your files before trying again.',
    'Action non confirmée. Actualisez vos fichiers avant de réessayer.',
  )
  const changed = t(
    'The file or folder changed. Refresh and choose it again.',
    'Le fichier ou dossier a changé. Actualisez la liste et sélectionnez-le à nouveau.',
  )
  const invalid = t(
    'Choose a valid Verso draft without private pack content, up to 16 MiB.',
    'Choisissez un projet Verso valide sans collection privée, limité à 16 Mio.',
  )
  function ensureScope() {
    if (scope.current !== localNamespace()) throw new DriveFailure(contextChanged)
  }
  async function request(url: string, options: RequestInit = {}) {
    ensureScope()
    const response = await studioFetch(url, { cache: 'no-store', ...options })
    ensureScope()
    if (response.ok) return response
    switch (response.status) {
      case 400:
        throw new DriveFailure(
          t(
            'Check the name, file type and contents before retrying.',
            'Vérifiez le nom, le format et le contenu du fichier.',
          ),
        )
      case 401:
      case 403:
        throw new DriveFailure(
          t(
            'Check workspace access and reconnect Google Drive.',
            'Vérifiez vos droits et reconnectez Google Drive.',
          ),
        )
      case 404:
        throw new DriveFailure(changed)
      case 409:
        throw new DriveFailure(
          t(
            'The item changed or that name is already in use. Refresh and use a different name.',
            'Élément modifié ou nom déjà utilisé. Actualisez et changez le nom.',
          ),
        )
      case 413:
        throw new DriveFailure(
          t(
            'Use up to 16 MiB per draft, 48 MiB per original and 1,500 items per folder.',
            'Limites de 16 Mio par projet, 48 Mio par original et 1 500 éléments par dossier.',
          ),
        )
      default:
        throw new DriveFailure(generic)
    }
  }
  async function run(work: () => Promise<void>) {
    if (working.current) return
    working.current = true
    setBusy(true)
    fail('')
    status('')
    try {
      await work()
    } catch (e) {
      fail(e instanceof DriveFailure ? e.message : mediaProblem(e, fr) || generic)
    } finally {
      working.current = false
      setBusy(false)
    }
  }
  async function browse(route: DriveEntry[]) {
    const id = folderId(route)
    const r = await request('/api/drive' + query({ parent: id }))
    const data: Listing = await r.json()
    const f = data.folder
    if (
      !validEntry(f) ||
      !f.folder ||
      (id && f.id !== id) ||
      (route.length > 1 && f.parentId !== route.at(-2)!.id)
    )
      throw new DriveFailure(changed)
    const children = data.entries ?? []
    if (
      !Array.isArray(children) ||
      children.some((v) => !validEntry(v) || v.parentId !== f.id || v.id === f.id) ||
      new Set(children.map((e) => e.id)).size !== children.length
    )
      throw new DriveFailure(changed)
    setPath([...route.slice(0, -1), f])
    show(
      children.filter(v => route.length > 1 || !v.folder || v.name !== mediaFolder).sort(
        (a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, fr ? 'fr' : 'en'),
      ),
    )
    scroller.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const timer = setTimeout(() => void run(() => browse([])), 0)
    return () => {
      clearTimeout(timer)
      el.close()
    }
  }, [])
  function reset() {
    edit(undefined)
    name('')
    agree(false)
    pick(undefined)
    setToLibrary(false)
    setPhotos(undefined)
    list([])
    select('')
    fail('')
    status('')
  }
  function cancel() {
    if (working.current) return
    if (moving)
      void run(async () => {
        await browse(returnPath)
        reset()
      })
    else reset()
  }
  function open(action: Action, item?: DriveEntry) {
    if (working.current || !current) return
    reset()
    edit({ action, item })
    if (action === 'rename') name(item!.name)
    if (action === 'move') back(path)
    scroller.current?.scrollTo(0, 0)
    if (action === 'draft')
      void run(async () => {
        await save()
        const rows: Summary[] = (await (await request('/api/projects')).json()) ?? []
        let removed: string[] = []
        try {
          removed = JSON.parse(localStorage.getItem(scope.current + '.trash') || '[]')
        } catch {
          throw new DriveFailure(contextChanged)
        }
        list(rows.filter((p) => /^[\w-]{1,64}$/.test(p.id) && !removed.includes(p.id)))
      })
  }
  function chooseDraft(id: string) {
    select(id)
    agree(false)
    const project = drafts.find((p) => p.id === id)
    name(
      project
        ? Array.from(project.name.replace(/[\/\\\p{Cc}\p{Cf}]/gu, ' '))
            .slice(0, 80)
            .join('')
            .trim() +
            ' · r' +
            project.revision +
            '.json'
        : '',
    )
  }
  async function upload(data: Blob) {
    const digest = await driveDigest(data)
    const r = await request('/api/drive/upload' + query({ parent: current, name: text }), {
      method: 'POST',
      headers: { 'Content-Type': data.type },
      body: data,
    })
    const result: DriveEntry = await r.json()
    if (
      !validEntry(result) ||
      result.folder ||
      result.name !== text ||
      result.parentId !== current ||
      result.size !== data.size ||
      result.digest !== digest ||
      result.mime !== data.type
    )
      throw new DriveFailure(generic)
  }
  async function restore(entry: DriveEntry) {
    if (!writable(entry.mime) || entry.size > (projectMime(entry.mime) ? projectLimit(entry.mime) : originalLimit))
      throw new DriveFailure(changed)
    const response = await request('/api/drive/download' + query({ id: entry.id }))
    const data = await response.blob()
    if (data.size !== entry.size || (await driveDigest(data)) !== entry.digest)
      throw new DriveFailure(changed)
    ensureScope()
    const blob = data.slice(0, data.size, entry.mime)
    if (!projectMime(entry.mime)) {
      const localName = localOriginalName(entry.name, entry.mime)
      if (toLibrary) {
        if (!canImportPhoto) throw new DriveFailure(contextChanged)
        const { importDrivePhoto } = await import('./drivePhotos')
        const image = new File([blob], localName, { type: entry.mime })
        const added = await importDrivePhoto(scope.current, image).catch(() => {
          throw new DriveFailure(t(
            'Could not save this image. Check the format and available space.',
            'Enregistrement impossible. Vérifiez le format et l’espace disponible.',
          ))
        })
        return added
          ? t('Added to My uploads.', 'Image ajoutée à Mes imports.')
          : t('Already in My uploads.', 'Image déjà présente dans Mes imports.')
      }
      const result = await saveBlob(blob, localName)
      return result === 'cancelled'
        ? t('Download cancelled.', 'Téléchargement annulé.')
        : result === 'shared'
          ? t(
              'Share requested. Choose where to save the original.',
              'Partage demandé. Choisissez où enregistrer le fichier.',
            )
          : t('Download requested.', 'Téléchargement demandé.')
    }
    if (!draftWrite) throw new DriveFailure(contextChanged)
    const incoming = await openSnapshot(blob).catch((e) => {
      throw new DriveFailure(mediaProblem(e, fr) || invalid)
    })
    const { copy, media, parts, inventory } = incoming
    if (policy.matrix && copy.pages.length > policy.projectLimit(copy))
      throw new DriveFailure(
        t(
          'This project exceeds the page limit of your plan.',
          'Ce projet dépasse le nombre de pages de votre formule.',
        ),
      )
    ensureScope()
    await save()
    const files = await collectParts(request, parts, inventory)
    ensureScope()
    const persist = async () => {
      const result: Summary = await (
        await request('/api/projects/' + copy.id, {
          method: 'PUT',
          headers: { 'Content-Type': draftMime },
          body: JSON.stringify(copy),
        })
      ).json()
      if (result.id !== copy.id || result.revision !== 1) throw new DriveFailure(generic)
      return result
    }
    const saved = incoming.packed ? await restoreMedia(copy, media, files, persist) : await persist()
    window.dispatchEvent(new Event('studio:projectschange'))
    return t('New copy in My projects · ', 'Nouvelle copie dans Projets · ') + saved.name
  }
  const allowed = !!(
    canWrite &&
    current &&
    action &&
    (moving
      ? item && item.parentId !== current && !path.some((p) => item.id === p.id)
      : action === 'restore'
        ? item && confirmed && (!projectMime(item.mime) || draftWrite)
        : validDriveName(text) && (path.length !== 1 || text !== mediaFolder) &&
          (action === 'draft'
            ? chosen && confirmed && draftWrite
            : action === 'original'
              ? original && confirmed
              : action === 'rename'
                ? item?.name !== text
                : true))
  )
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!allowed || !action) return
    void run(async () => {
      if (action === 'restore') {
        const note = await restore(item!)
        reset()
        status(note)
        return
      }
      if (action === 'draft') {
        const project: Project = await (
          await request('/api/projects/' + encodeURIComponent(chosen!.id) + '?purpose=drive-copy')
        ).json()
        if (
          project.id !== chosen!.id ||
          project.revision !== chosen!.revision ||
          project.name !== chosen!.name
        )
          throw new DriveFailure(changed)
        const version = await snapshot(project).catch((e) => {
          throw new DriveFailure(mediaProblem(e, fr) || invalid)
        })
        await publishParts(request, version.frames)
        await upload(version.blob)
      } else if (action === 'original') {
        const file = original!
        await upload(file.slice(0, file.size, file.type.split(';')[0]))
      } else {
        const body =
          action === 'folder'
            ? { parent: current, name: text }
            : moving
              ? { id: item!.id, parent: current }
              : { id: item!.id, name: text }
        const result: DriveEntry = await (
          await request('/api/drive/' + action, {
            method: 'POST',
            headers: { 'Content-Type': draftMime },
            body: JSON.stringify(body),
          })
        ).json()
        if (
          !validEntry(result) ||
          result.parentId !== current ||
          (action === 'folder' ? !result.folder : result.id !== item?.id) ||
          result.name !== (moving ? item!.name : text)
        )
          throw new DriveFailure(generic)
      }
      const note = moving
        ? t('Moved to ', 'Déplacé dans ') + place
        : t('Saved in Google Drive · ', 'Enregistré dans Google Drive · ') + text
      reset()
      status(note)
      await browse(path)
    })
  }
  function chooseFile(file?: File) {
    fail('')
    pick(undefined)
    name('')
    agree(false)
    if (!file) return
    if (!file.size || file.size > originalLimit || !Object.hasOwn(originalTypes, file.type.split(';')[0])) {
      fail(
        t(
          'Choose an image, audio or video file up to 48 MiB.',
          'Choisissez une image, une vidéo ou un fichier audio de 48 Mio maximum.',
        ),
      )
      return
    }
    pick(file)
    name(file.name)
  }
  const labels: Record<Action, string> = {
    folder: t('New folder', 'Nouveau dossier'),
    move: t('Move', 'Déplacer'),
    rename: t('Rename', 'Renommer'),
    draft: t('Save a draft', 'Enregistrer un projet'),
    original: t('Upload original', 'Envoyer un original'),
    restore: restoreDraft
      ? t('Restore a copy', 'Restaurer une copie')
      : toLibrary
        ? t('Add to My uploads', 'Ajouter à Mes imports')
        : t('Download original', 'Télécharger l’original'),
  }
  const visible = moving ? entries.filter((v) => v.folder) : entries
  const nav = (route: DriveEntry[]) => void run(() => browse(route))
  const dismiss = () => {
    if (!working.current) close()
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="studio-drive"
      lang={fr ? 'fr' : 'en'}
      aria-labelledby="drive-title"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === dialog.current) dismiss()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (form) cancel()
        else dismiss()
      }}
    >
      <div className="df-frame">
        <header>
          <Cloud size={25} />
          <div>
            <h2 id="drive-title">Google Drive</h2>
            <small>{workspace}</small>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label={t('Close Drive', 'Fermer Drive')}
            onClick={dismiss}
          >
            <X size={19} />
          </button>
        </header>
        <div className="df-scroll" ref={scroller}>
          <p>
            {t(
              'Saved projects include original audio, video and animation settings. Anyone with folder access may see them.',
              'Les projets incluent les pistes audio, les vidéos et les réglages d’animation. Les personnes ayant accès au dossier peuvent les voir.',
            )}
          </p>
          {!canWrite && <small>{t('Read-only workspace', 'Espace en lecture seule')}</small>}
          {busy && <p role="status">{t('Working…', 'En cours…')}</p>}
          {error && (
            <p className="df-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="df-ok" role="status">
              {message}
            </p>
          )}
          <fieldset disabled={busy}>
            {(!action || moving) && (
              <nav aria-label={t('Drive folders', 'Dossiers Drive')}>
                <button
                  type="button"
                  aria-label={t('Up one level', 'Dossier parent')}
                  disabled={path.length <= 1}
                  onClick={() => nav(path.slice(0, -1))}
                >
                  <ArrowUp size={16} />
                </button>
                <div>
                  {path.map((p, index) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-current={p.id === current ? 'location' : undefined}
                      onClick={() => nav(path.slice(0, index + 1))}
                    >
                      {index > 0 && <ChevronRight size={14} />}
                      {p.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-label={t('Refresh files', 'Actualiser les fichiers')}
                  onClick={() => nav(path)}
                >
                  <RefreshCw size={16} />
                </button>
              </nav>
            )}
            {!form && canWrite && current && (
              <div className="df-actions">
                {draftWrite && (
                  <button type="button" className="df-dark" onClick={() => open('draft')}>
                    <CloudUpload size={17} />
                    {labels.draft}
                  </button>
                )}
                <button type="button" onClick={() => open('original')}>
                  <Upload size={16} />
                  {labels.original}
                </button>
                <button type="button" onClick={() => open('folder')}>
                  <FolderPlus size={16} />
                  {labels.folder}
                </button>
              </div>
            )}
            {action && (
              <form onSubmit={submit}>
                <h3>
                  {labels[action]}
                  {item ? ' · ' + item.name : ''}
                </h3>
                <small>
                  {moving
                    ? t('Choose the destination folder', 'Choisissez la destination')
                    : t('Folder', 'Dossier')}{' '}
                  · {place}
                </small>
                {action === 'draft' && (
                  <>
                    <label>
                      {t('Saved project', 'Projet enregistré')}
                      <select value={selected} onChange={(e) => chooseDraft(e.target.value)} required>
                        <option value="">{t('Select a draft', 'Choisir un projet')}</option>
                        {drafts.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} · r{d.revision} ·{' '}
                            {new Date(d.updated).toLocaleString(fr ? 'fr' : 'en')}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!busy && !drafts.length && (
                      <p>{t('Save a local draft first.', 'Enregistrez d’abord un projet local.')}</p>
                    )}
                    <p>
                      {t(
                        'Up to 16 MiB. Private pack projects stay in Verso. This copy includes text, comments and embedded images.',
                        '16 Mio maximum. Les projets des collections privées restent dans Verso. La copie contient les textes, commentaires et images intégrées.',
                      )}
                    </p>
                  </>
                )}
                {canImportPhoto && (
                  <label>
                    {t('Save image to', 'Enregistrer l’image dans')}
                    <select
                      value={toLibrary ? 'library' : 'device'}
                      onChange={(e) => {
                        setToLibrary(e.target.value === 'library')
                        agree(false)
                      }}
                    >
                      <option value="device">{t('This device', 'Cet appareil')}</option>
                      <option value="library">{t('My uploads', 'Mes imports')} · {workspace}</option>
                    </select>
                  </label>
                )}
                {action === 'original' && (
                  <>
                    {draftWrite && (
                      <button type="button" onClick={() => {
                        chooseFile()
                        if (photos) return setPhotos(undefined)
                        void run(async () => {
                          const { drivePhotos } = await import('./drivePhotos')
                          setPhotos(await drivePhotos(scope.current))
                        })
                      }}>
                        {photos
                          ? t('Choose a device file', 'Choisir un fichier sur cet appareil')
                          : t('Choose from My uploads', 'Choisir dans Mes imports')}
                      </button>
                    )}
                    {photos ? (
                      photos.length ? (
                        <label>
                          {t('Workspace photo', 'Photo de cet espace')}
                          <select
                            value={selectedPhoto?.id || ''}
                            onChange={(e) => chooseFile(photos.find((photo) => photo.id === e.target.value)?.file)}
                          >
                            <option value="">{t('Choose a photo', 'Choisir une photo')}</option>
                            {photos.map((photo) => (
                              <option key={photo.id} value={photo.id}>
                                {photo.name} · {bytes(photo.file.size)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <p>{t('No uploaded JPEG, PNG or WebP originals here.', 'Aucun original JPEG, PNG ou WebP ici.')}</p>
                      )
                    ) : (
                    <label>
                      {t('Media on this device · 48 MiB max', 'Média de cet appareil · 48 Mio maximum')}
                      <input
                        type="file"
                        accept={Object.keys(originalTypes).join(',')}
                        onChange={(e) => chooseFile(e.target.files?.[0])}
                      />
                    </label>
                    )}
                    {selectedPhoto?.preview && (
                      <img className="df-preview" src={selectedPhoto.preview} alt={selectedPhoto.name} />
                    )}
                    {original && (
                      <small>
                        {original.name} · {bytes(original.size)}
                      </small>
                    )}
                  </>
                )}
                {!moving && action !== 'restore' && (
                  <label>
                    {t('Name in Drive', 'Nom dans Drive')}
                    <input
                      type="text"
                      required
                      autoFocus={action === 'rename' || action === 'folder'}
                      value={title}
                      onChange={(e) => {
                        name(e.target.value)
                        agree(false)
                      }}
                    />
                  </label>
                )}
                {text && !validDriveName(text) && (
                  <p>
                    {t(
                      'Use a shorter name without slashes.',
                      'Utilisez un nom plus court sans barre oblique.',
                    )}
                  </p>
                )}
                {(action === 'draft' || action === 'original' || action === 'restore') && (
                  <label className="df-check">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => agree(e.target.checked)}
                      disabled={action === 'draft' ? !chosen : action === 'original' ? !original : false}
                    />
                    {action === 'restore'
                      ? restoreDraft
                        ? t(
                            'Restore a new copy with all included media. Existing projects stay intact.',
                            'Restaurer une copie avec tous les médias inclus. Les projets existants restent intacts.',
                          )
                        : toLibrary
                          ? t('Save this image in the current workspace.', 'Enregistrer cette image dans l’espace actuel.')
                          : t(
                            'Save a copy of this file to my device.',
                            'Enregistrer une copie sur mon appareil.',
                          )
                      : action === 'original'
                        ? t(
                            'I have permission to upload this original file, including any voices and location metadata, to Google Drive.',
                            'Je peux transférer cet original, y compris les voix et données de localisation, sur Google Drive.',
                          )
                        : t(
                            'I can save this project, including original videos and all audio tracks, to Google Drive.',
                            'Je peux enregistrer ce projet avec ses vidéos et toutes ses pistes audio sur Google Drive.',
                          )}
                  </label>
                )}
                <div className="df-actions">
                  <button type="button" onClick={cancel}>
                    {t('Cancel', 'Annuler')}
                  </button>
                  <button className="df-dark" type="submit" disabled={!allowed}>
                    {moving
                      ? t('Move here', 'Déplacer ici')
                      : action === 'folder'
                        ? t('Create folder', 'Créer le dossier')
                        : labels[action]}
                  </button>
                </div>
              </form>
            )}
            {(!action || moving) && (
              <div className="df-rows">
                {!visible.length && parent && !busy && (
                  <p className="df-empty">
                    {moving
                      ? t('No subfolders here.', 'Aucun sous-dossier.')
                      : t('This folder is empty.', 'Ce dossier est vide.')}
                  </p>
                )}
                {visible.map((v) => {
                  const syncVersion = parent?.name === syncFolder ? parseVersion(v) : undefined
                  const managed = !!syncVersion || (v.folder && path.length === 1 && v.name === syncFolder)
                  const Icon = v.folder
                    ? Folder
                    : projectMime(v.mime)
                      ? FileJson
                      : v.mime.startsWith('image/')
                        ? Picture
                        : v.mime.startsWith('video/')
                          ? FileVideo
                          : FileMusic
                  const title = (
                    <>
                      <Icon size={20} />
                      <span>
                        {syncVersion ? syncVersion.name + ' · ' + v.digest.slice(0, 8) : v.name}
                        <small>
                          {v.folder
                            ? t('Folder', 'Dossier')
                            : (v.mime === packageMime ? t('Project with media', 'Projet avec médias') : v.mime === draftMime ? t('Draft', 'Projet') : v.mime) +
                              ' · ' +
                              bytes(v.size)}
                        </small>
                      </span>
                    </>
                  )
                  return (
                    <div key={v.id} className="df-item">
                      {v.folder ? (
                        <button
                          className="df-open"
                          disabled={!canPick(v, path) || item?.id === v.id}
                          onClick={() => nav([...path, v])}
                        >
                          {title}
                          <ChevronRight size={16} />
                        </button>
                      ) : (
                        <div>{title}</div>
                      )}
                      {canWrite && !moving && (
                        <div className="df-buttons">
                          {!v.folder && writable(v.mime) && (!projectMime(v.mime) || draftWrite) && (
                            <button
                              type="button"
                              onClick={() => open('restore', v)}
                              aria-label={
                                (projectMime(v.mime)
                                  ? t('Restore', 'Restaurer')
                                  : t('Download', 'Télécharger')) +
                                ' ' +
                                v.name
                              }
                            >
                              <Download size={16} />
                              {projectMime(v.mime)
                                ? t('Restore', 'Restaurer')
                                : t('Download', 'Télécharger')}
                            </button>
                          )}
                          {!managed && <>
                          <button
                            type="button"
                            title={labels.rename}
                            aria-label={labels.rename + ' ' + v.name}
                            onClick={() => open('rename', v)}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            title={labels.move}
                            aria-label={labels.move + ' ' + v.name}
                            onClick={() => open('move', v)}
                          >
                            <FolderInput size={17} />
                          </button>
                          </>}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </fieldset>
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
