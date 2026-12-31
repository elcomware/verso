import {FileReview,type PackReviewStep} from '../workspace/FileReview'
import { FileLocationHelp } from '../../ui/FileLocationHelp'
import { useOperation } from '../../ui/useOperation'
import { usePolicy } from '../../app/Policy'
import { catalog, categories } from './catalog'
import { PackContents } from './PackContents'
import { StarterButtons } from './InstalledStarters'
import { unpack, packExtension, projectExtension } from '../../ports/nativeFiles'
import { useEffect, useRef, useState } from 'react'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import { saveBlob } from '../../adapters/platform'
import type { Installed, Recipe } from '../../ports/creative'
import { PrivatePackError, backup, restoreContents, starterPack, shareable, styleFor, writePack } from './versopack'

type Props = {
  workspace: string
  privateWorkspace?: string
  useStarter?: (file: File, restricted: boolean) => void
  fr: boolean
  packs: Installed[]
  refresh: () => Promise<void>
  apply?: (recipe: Recipe, name: string) => void
  browse: (id: string) => void
}
export function CreativePacks({
  workspace,
  privateWorkspace,
  useStarter,
  fr,
  packs,
  refresh,
  apply,
  browse,
}: Props) {
  const [category, filter] = useState('')
  const [query, search] = useState('')
  const policy = usePolicy()
  const begin = useOperation(
    workspace,
    privateWorkspace,
    policy.plan,
    policy.can('assets.read'),
    policy.can('assets.write'),
    policy.can('projects.write'),
    policy.enabled('packs'),
  )
  const pending = useRef<() => void>(() => {})
  const library = creativeLibrary(workspace, () => pending.current())
  const t = (en: string, frText: string) => (fr ? frText : en)
  const project = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [review, setReview]=useState<PackReviewStep>()
  useEffect(()=>setReview(undefined),[workspace,privateWorkspace,policy.plan,policy.can('assets.write'),policy.can('assets.read')])
  const [remove, confirm] = useState('')
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options: { mode: string }) => Promise<FileSystemDirectoryHandle>
    }
  ).showDirectoryPicker
  const [usage, setUsage] = useState<{ bytes: number; retained: number }>()
  const controller = useRef<AbortController | null>(null)
  const [step, setStep] = useState('')
  useEffect(() => {
    let live = true
    library
      .usage()
      .then((result) => {
        if (live) setUsage(result)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [workspace, packs])
  useEffect(() => () => controller.current?.abort(), [workspace])
  const [external, setExternal] = useState(false)
  useEffect(() => {
    library
      .external()
      .then(setExternal)
      .catch(() => {})
  }, [workspace])
  const portable = packs.filter((pack) => shareable(pack.manifest))
  async function saveChecked(data: Promise<Blob>, name: string) {
    const blob = await data
    pending.current()
    return saveBlob(blob, name)
  }
  async function run(action: () => Promise<unknown>) {
    if (busy || !policy.requireAccess('packs')) return
    const guard = begin()
    controller.current = new AbortController()
    pending.current = () => {
      guard()
      controller.current?.signal.throwIfAborted()
    }
    setBusy(true)
    setMessage('')
    try {
      const result = await action()
      guard()
      if (result === 'cancelled') return
      await refresh()
      const mirror = await library.external()
      guard()
      setExternal(mirror)
      confirm('')
      setMessage(t('Library updated.', 'Bibliothèque mise à jour.'))
    } catch (e) {
      if (e instanceof PrivatePackError)
        setMessage(t('Open this pack in the authorised private workspace.', 'Ouvrez ce pack dans l’espace privé autorisé.'))
      else if ((e as Error).name !== 'AbortError')
        setMessage(
          t(
            'Could not complete the operation. Check the pack, version, storage and drive access.',
            'Opération impossible. Vérifiez le pack, la version, le stockage et l’accès au disque.',
          ),
        )
    } finally {
      controller.current = null
      setStep('')
      setBusy(false)
    }
  }
  return (
    <>
      {busy && step && (
        <div role="status">
          {step}{' '}
          <button className="sb" onClick={() => controller.current?.abort()}>
            {t('Cancel', 'Annuler')}
          </button>
        </div>
      )}
      {review&&<div className="ss folio"><FileReview step={review} fr={fr} workspace={t('This device','Cet appareil')} close={()=>setReview(undefined)}/></div>}
      <fieldset className="ml-portable" disabled={busy}>
        <legend>{t('Portable library', 'Bibliothèque portable')}</legend>
        <input
          type="file"
          ref={input}
          hidden
          accept={packExtension}
          aria-label={t('Verso pack or backup', 'Pack ou sauvegarde Verso')}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              void run(async () => {
                const contents = await unpack(file, 'pack', undefined, {
                  signal: controller.current?.signal,
                  progress: (step) =>
                    setStep(
                      step === 'reading'
                        ? t('Checking archive…', 'Vérification…')
                        : t('Checking assets…', 'Validation des ressources…'),
                    ),
                })
                const packs = await restoreContents(contents, privateWorkspace)
                pending.current()
                setStep('')
                if(!policy.can('assets.write'))throw Error('Read only')
                setReview({kind:'pack',file,packs,install:async()=>{
                  if(!policy.can('assets.write'))return
                  await run(async()=>library.install(packs))
                  setReview(undefined)
                }})
                return 'cancelled'
              })
          }}
        />
        <details>
          <summary>{t('Create a local starter pack', 'Créer un pack de démarrage local')}</summary>
          <p>
            {t(
              'Choose your own .verso export. Layers, groups and recordings are included. Only copy material you have permission to reuse. No redistribution rights are granted.',
              'Choisissez votre export .verso. Calques, groupes et enregistrements sont inclus. Vérifiez les autorisations de réutilisation. Aucun droit de redistribution accordé.',
            )}
          </p>
          <input
            type="file"
            hidden
            ref={project}
            accept={projectExtension}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void run(async () => saveChecked(starterPack(file), 'Starter' + packExtension))
            }}
          />
          <button type="button" className="sb" onClick={() => project.current?.click()}>
            {t('Pack my project', 'Créer le pack de mon projet')}
          </button>
        </details>
        <div>
          <button className="sb" disabled={!policy.can('assets.write')} onClick={() => input.current?.click()}>
            {t('Install or restore', 'Installer ou restaurer')}
          </button>
          <FileLocationHelp fr={fr} />
          <button
            className="sb"
            disabled={!portable.length}
            onClick={() =>
              run(async () => {
                const data = await Promise.all(portable.map((p) => library.open(p)))
                return saveChecked(backup(data), 'Verso-library' + packExtension)
              })
            }
          >
            {t('Back up packs', 'Sauvegarder les packs')}
          </button>
        </div>
        <small>
          {t(
            'Pack export only (CC0 and CC BY). Not a workspace backup. Private assets and uploads stay on this device.',
            'Export des packs CC0 et CC BY uniquement, pas de l’espace de travail. Les fichiers privés restent ici.',
          )}
        </small>
        {
          <details>
            <summary>{t('Storage location', 'Emplacement de stockage')}</summary>
            {usage && (
              <p>
                {(usage.bytes / 1048576).toFixed(1)} MiB ·{' '}
                {t('Local pack storage · offline copy', 'Packs locaux · copie hors ligne')}
                <br />
                {(usage.retained / 1048576).toFixed(1)} MiB{' '}
                {t(
                  'outside installed revisions. Kept for linked projects; not safe to delete automatically.',
                  'hors révisions installées. Conservés pour les projets liés, sans suppression automatique.',
                )}
              </p>
            )}
            {!picker && (
              <p>
                {t(
                  'Folder mirroring is unavailable in this app. Device storage is active.',
                  'La copie miroir est indisponible ici. Stockage local actif.',
                )}
              </p>
            )}
            <p>
              {external
                ? t('External folder active', 'Dossier externe actif')
                : t('On this device', 'Sur cet appareil')}
            </p>
            <p>
              {t(
                'Copy pack originals to a folder. Keep a recovery copy on this device.',
                'Copiez les originaux dans un dossier. Une copie de secours reste sur cet appareil.',
              )}
            </p>
            <div>
              {picker && (
                <button
                  className="sb"
                  onClick={() =>
                    run(async () => library.relocate(await picker.call(window, { mode: 'readwrite' })))
                  }
                >
                  {t('Choose folder', 'Choisir un dossier')}
                </button>
              )}
              {external && (
                <button className="sb" onClick={() => run(() => library.relocate())}>
                  {t('Use device copy', 'Utiliser la copie locale')}
                </button>
              )}
            </div>
          </details>
        }
        {message && <p role="status">{message}</p>}
        <label>
          {t('Installed assets', 'Ressources installées')}
          <select value={category} onChange={(e) => filter(e.target.value)}>
            <option value="">{t('All categories', 'Toutes les catégories')}</option>
            {categories.map((names, i) => (
              <option key={i} value={i}>
                {names[fr ? 1 : 0]}
              </option>
            ))}
          </select>
        </label>
        <input
          type="search"
          aria-label={t('Search across packs', 'Rechercher dans les packs')}
          placeholder={t('Name, tag, source or license', 'Nom, mot-clé, source ou licence')}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {(category || query) && !packs.some((p) => catalog(p, category, query).length) && (
          <p role="status">
            {t(
              'No installed matches. Import footage in Video and manage voices in Narration.',
              'Aucun résultat installé. Importez les séquences dans Vidéo et gérez les voix dans Narration.',
            )}
          </p>
        )}
        {packs
          .filter(
            (p) => !p.manifest.privateWorkspace || p.manifest.privateWorkspace === privateWorkspace,
          )
          .map((pack) => {
            const assets = catalog(pack, category, query)
            if ((category || query) && !assets.length) return null
            const m = pack.manifest
            return (
              <section key={m.id}>
                <strong>
                  {m.source} · v{m.version}
                </strong>
                <p>
                  {t('Installed', 'Installé')} · {m.license} {m.provenance}
                </p>
                <PackContents pack={{ ...pack, assets }} fr={fr} />
                <StarterButtons {...{ pack, workspace, privateWorkspace, useStarter, fr }} />
                {assets.map(
                  ({ meta, recipe }) =>
                    recipe &&
                    apply && (
                      <button
                        className="sb"
                        key={meta.id}
                        onClick={() => apply(styleFor(pack, meta.id), meta.names[fr ? 'fr' : 'en'])}
                      >
                        {recipe.accent && (
                          <span style={{ background: recipe.accent, width: 16, height: 16 }} />
                        )}
                        {t('New design', 'Nouvelle création')} · {meta.names[fr ? 'fr' : 'en']}{' '}
                        {recipe.font}
                      </button>
                    ),
                )}
                <div>
                  {assets.some((a) => ['image', 'background'].includes(a.meta.type)) && (
                    <button className="sb" onClick={() => browse(m.id)}>
                      {t('Browse images', 'Voir les images')}
                    </button>
                  )}
                  {shareable(m) ? (
                    <button
                      className="sb"
                      onClick={() =>
                        run(async () =>
                          saveChecked(writePack(await library.open(pack)), m.id + packExtension),
                        )
                      }
                    >
                      {t('Export pack', 'Exporter le pack')}
                    </button>
                  ) : (
                    <small>{t('Local only', 'Usage local')}</small>
                  )}
                  {pack.previous && (
                    <button className="sb" disabled={!policy.can('assets.write')} onClick={() => run(() => library.rollback(pack))}>
                      {t('Restore', 'Rétablir')} v{pack.previous.manifest.version}
                    </button>
                  )}
                  <button
                    className="sb"
                    disabled={!policy.can('assets.write')}
                    onClick={() =>
                      remove === m.id ? run(() => library.remove(m.id, m.version)) : confirm(m.id)
                    }
                  >
                    {remove === m.id
                      ? t('Confirm removal', 'Confirmer le retrait')
                      : t('Uninstall', 'Désinstaller')}
                  </button>
                </div>
              </section>
            )
          })}
      </fieldset>
    </>
  )
}
