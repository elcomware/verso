import { StarterButtons } from './InstalledStarters'
import { packExtension } from '../../ports/nativeFiles'
import { useEffect, useRef, useState } from 'react'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import { saveBlob } from '../../adapters/platform'
import type { Installed, Recipe } from '../../ports/creative'
import { backup, restore, shareable, styleFor, writePack } from './versopack'

type Props = {
  workspace: string
  privateWorkspace?: string
  useStarter?: (file: File, restricted: boolean) => void
  fr: boolean
  packs: Installed[]
  refresh: () => Promise<void>
  apply: (recipe: Recipe, name: string) => void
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
  const library = creativeLibrary(workspace)
  const t = (en: string, frText: string) => (fr ? frText : en)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [remove, confirm] = useState('')
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options: { mode: string }) => Promise<FileSystemDirectoryHandle>
    }
  ).showDirectoryPicker
  const [external, setExternal] = useState(false)
  useEffect(() => {
    library
      .external()
      .then(setExternal)
      .catch(() => {})
  }, [workspace])
  const portable = packs.filter((pack) => shareable(pack.manifest))
  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const result = await action()
      if (result === 'cancelled') return
      await refresh()
      setExternal(await library.external())
      confirm('')
      setMessage(t('Library updated.', 'Bibliothèque mise à jour.'))
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setMessage(
          t(
            'Could not complete the operation. Check the pack, version, storage and drive access.',
            'Opération impossible. Vérifiez le pack, la version, le stockage et l’accès au disque.',
          ),
        )
    } finally {
      setBusy(false)
    }
  }
  return (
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
          if (file) void run(async () => library.install(await restore(file, privateWorkspace)))
        }}
      />
      <div>
        <button className="sb" onClick={() => input.current?.click()}>
          {t('Install or restore', 'Installer ou restaurer')}
        </button>
        <button
          className="sb"
          disabled={!portable.length}
          onClick={() =>
            run(async () => {
              const data = await Promise.all(portable.map((p) => library.open(p)))
              return saveBlob(await backup(data), 'Verso-library' + packExtension)
            })
          }
        >
          {t('Back up packs', 'Sauvegarder les packs')}
        </button>
      </div>
      <small>
        {t(
          'Backups include CC0 and CC BY packs only. Personal uploads stay on this device.',
          'Seuls les packs CC0 et CC BY sont sauvegardés. Les imports personnels restent sur cet appareil.',
        )}
      </small>
      {(picker || external) && (
        <details>
          <summary>{t('Storage location', 'Emplacement de stockage')}</summary>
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
      )}
      {message && <p role="status">{message}</p>}
      {packs.map((pack) => {
        const m = pack.manifest
        return (
          <section key={m.id}>
            <strong>
              {m.id} · v{m.version}
            </strong>
            <p>
              {m.source} · {m.license} {m.provenance}
            </p>
            <StarterButtons {...{ pack, workspace, privateWorkspace, useStarter, fr }} />
            {pack.assets.map(
              ({ meta, recipe }) =>
                recipe && (
                  <button
                    className="sb"
                    key={meta.id}
                    onClick={() => apply(styleFor(pack, meta.id), meta.names[fr ? 'fr' : 'en'])}
                  >
                    {recipe.accent && (
                      <span style={{ background: recipe.accent, width: 16, height: 16 }} />
                    )}
                    {t('New design', 'Nouvelle création')} · {meta.names[fr ? 'fr' : 'en']} {recipe.font}
                  </button>
                ),
            )}
            <div>
              {pack.assets.some((a) => ['image', 'background'].includes(a.meta.type)) && (
                <button className="sb" onClick={() => browse(m.id)}>
                  {t('Browse images', 'Voir les images')}
                </button>
              )}
              {shareable(m) ? (
                <button
                  className="sb"
                  onClick={() =>
                    run(async () =>
                      saveBlob(await writePack(await library.open(pack)), m.id + packExtension),
                    )
                  }
                >
                  {t('Export pack', 'Exporter le pack')}
                </button>
              ) : (
                <small>{t('Local only', 'Usage local')}</small>
              )}
              {pack.previous && (
                <button className="sb" onClick={() => run(() => library.rollback(pack))}>
                  {t('Restore', 'Rétablir')} v{pack.previous.manifest.version}
                </button>
              )}
              <button
                className="sb"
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
  )
}
