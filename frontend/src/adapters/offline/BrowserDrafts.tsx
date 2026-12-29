import { useEffect, useState } from 'react'
import { Download, HardDrive, WifiOff, RefreshCw } from 'lucide-react'
import type { Project } from '../../features/projects/model'
import { browserDrafts } from '../platform'
import { Preview } from '../../features/rendering/Preview'
import { Dialog } from '../../ui/UI'
import { durableStorage, prepareDraft } from './install'
import { browserDraftAllowed, storageMessage, conflict, readBrowserDraft } from './storage'
import './drafts.css'

type Props = {
  project: Project
  replace: (doc: Project) => void
  save: () => Promise<void>
  status: string
  opened: boolean
  close: () => void
}
const localURL = '/offline/studio.html#canvas'
export function BrowserDrafts({ project, replace, save, status, opened, close }: Props) {
  const fr = project.locale === 'fr'
  const t = (en: string, frText: string) => (fr ? frText : en)
  const [durable, setDurable] = useState<boolean>()
  const [existing, found] = useState(false)
  const [alert, warn] = useState('')
  const [notice, report] = useState('')
  const [busy, working] = useState(false)
  const [reminder, remind] = useState(false)
  const unavailable = status.startsWith('Storage unavailable')
  const stale = browserDrafts && status.endsWith(conflict)
  const [newer, compare] = useState<Project>()
  useEffect(() => {
    let active = true
    compare(undefined)
    if (stale) {
      // A comparison is advisory. Only the new project ID will be written.
      void readBrowserDraft(project.id)
        .then((doc) => {
          if (active) compare(doc)
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [project.id, stale])
  useEffect(() => {
    let live = true
    void durableStorage().then((value) => {
      if (!live) return
      setDurable(value)
      if (!value && browserDrafts) remind(true)
    })
    if (!browserDrafts && navigator.serviceWorker)
      void navigator.serviceWorker
        .getRegistration(localURL)
        .then((worker) => {
          if (live) found(!!worker?.active)
        })
        .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    if (browserDrafts && (status.startsWith('Save failed') || status.startsWith('Storage unavailable'))) {
      warn(status)
      report('')
      remind(true)
    }
  }, [status])
  if (!opened && !reminder) return null
  const dismiss = () => {
    if (busy) return
    remind(false)
    warn('')
    report('')
    if (opened) close()
  }
  async function run(action: () => Promise<void>) {
    working(true)
    report('')
    try {
      await action()
    } catch (e) {
      warn(storageMessage(e))
    } finally {
      working(false)
    }
  }
  function backup() {
    void run(async () => {
      await (await import('../../features/projects/portable')).downloadBackup(project)
      report(
        t(
          'Backup prepared. Check your downloads for the .ewstudio file.',
          'Sauvegarde prête. Vérifiez le fichier .ewstudio dans vos téléchargements.',
        ),
      )
    })
  }
  function visit(url: string, copy = false) {
    void run(async () => {
      await save()
      if (copy) await prepareDraft(project)
      location.assign(url)
    })
  }
  const allowed = browserDraftAllowed(project)
  return (
    <Dialog title={t('Offline drafts', 'Brouillons hors ligne')} close={dismiss} width={448}>
      <section className="browser-drafts" aria-busy={busy} lang={project.locale}>
        {alert && (
          <p role="alert">
            {fr && alert.includes(conflict)
              ? 'Une modification a été enregistrée dans un autre onglet. Gardez les deux copies ou téléchargez une sauvegarde.'
              : fr && alert.includes('Browser storage is full')
                ? 'Stockage du navigateur plein. Libérez de l’espace et réessayez, ou téléchargez une sauvegarde.'
                : alert}
          </p>
        )}
        {stale && newer && (
          <div className="draft-comparison">
            {[newer, project].map((doc, i) => (
              <figure key={i}>
                <Preview p={doc.pages[0]} format={doc.format} lang={doc.locale} />
                <figcaption>
                  <strong>
                    {i ? t('Your edits', 'Vos modifications') : t('Saved copy', 'Copie enregistrée')}
                  </strong>
                  {i === 0 && (
                    <time dateTime={doc.updated}>
                      {new Date(doc.updated).toLocaleString(fr ? 'fr' : 'en', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </time>
                  )}
                  <span>{doc.pages[0][doc.locale].title}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        {!stale && (
          <p>
            {browserDrafts
              ? t(
                  'These copies stay in this browser, even after reconnecting. Bookmark this page to reopen them offline. Import a backup in My projects to move your edits back.',
                  'Ces copies restent dans ce navigateur, même après la reconnexion. Ajoutez cette page aux favoris pour les rouvrir hors ligne. Importez une sauvegarde dans Projets pour transférer vos modifications.',
                )
              : t(
                  'Save an independent guest copy with its media and the editor on this device. Anyone using this browser profile can open it. Changes stay separate from the original.',
                  'Conservez une copie indépendante avec ses médias et l’éditeur sur cet appareil. Toute personne utilisant ce profil de navigateur pourra l’ouvrir. Les modifications restent séparées de l’original.',
                )}
          </p>
        )}
        {durable === false && !stale && (
          <div className="temporary">
            <HardDrive size={18} aria-hidden />
            <div>
              <strong>
                {t('Browser storage may be temporary', 'Stockage du navigateur potentiellement temporaire')}
              </strong>
              <p>
                {t(
                  'The browser may clear drafts when space runs low or private browsing ends. Keep a portable backup.',
                  'Le navigateur peut effacer les brouillons si l’espace manque ou à la fermeture du mode privé. Conservez une sauvegarde portable.',
                )}
              </p>
              {navigator.storage?.persist && (
                <button
                  className="sb"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const kept = await navigator.storage.persist()
                      setDurable(kept)
                      report(
                        kept
                          ? t('Persistent storage enabled.', 'Stockage permanent activé.')
                          : t(
                              'Storage is still temporary. Keep a backup.',
                              'Le stockage reste temporaire. Conservez une sauvegarde.',
                            ),
                      )
                    })
                  }
                >
                  {t('Request persistent storage', 'Demander un stockage permanent')}
                </button>
              )}
            </div>
          </div>
        )}
        {!allowed && (
          <p role="alert">
            {t(
              'Private designs must stay in the authorised workspace.',
              'Les créations privées restent dans l’espace autorisé.',
            )}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {browserDrafts ? (
          <>
            {stale ? (
              <button
                className="sb dark"
                disabled={busy || !allowed}
                onClick={() =>
                  void run(async () => {
                    const branch = await prepareDraft(project)
                    replace(branch)
                    warn('')
                    report(
                      t(
                        'Both drafts saved. You are editing your copy.',
                        'Les deux brouillons sont enregistrés. Vous modifiez votre copie.',
                      ),
                    )
                  })
                }
              >
                {t('Keep both drafts', 'Garder les deux brouillons')}
              </button>
            ) : alert ? (
              <button
                className="sb dark"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if (unavailable) {
                      location.reload()
                      return
                    }
                    await save()
                    warn('')
                    report(t('Saved in this browser.', 'Enregistré dans ce navigateur.'))
                  })
                }
              >
                <RefreshCw />
                {unavailable ? t('Reload', 'Recharger') : t('Retry save', 'Réessayer')}
              </button>
            ) : (
              <button className="sb dark" disabled={busy} onClick={dismiss}>
                {t('Continue editing', 'Continuer à modifier')}
              </button>
            )}
          </>
        ) : (
          <>
            {allowed && (
              <button disabled={busy} className="sb dark" onClick={() => visit(localURL, true)}>
                <WifiOff />
                {t('Save and open offline copy', 'Créer et ouvrir la copie hors ligne')}
              </button>
            )}
            {existing && (
              <button disabled={busy} className="sb" onClick={() => visit(localURL)}>
                {t('Open existing drafts', 'Ouvrir les brouillons existants')}
              </button>
            )}
          </>
        )}
        {allowed && !unavailable && (
          <button className="sb" disabled={busy} onClick={backup}>
            <Download />
            {t('Download portable backup', 'Télécharger une sauvegarde')}
          </button>
        )}
        {browserDrafts && navigator.onLine && !alert && (
          <button disabled={busy} className="sb" onClick={() => visit('/#projects')}>
            {t('Return to connected projects', 'Revenir aux projets connectés')}
          </button>
        )}
        {busy && <p role="status">{t('Please keep this tab open…', 'Gardez cet onglet ouvert…')}</p>}
      </section>
    </Dialog>
  )
}
