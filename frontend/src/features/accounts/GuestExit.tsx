import { useState } from 'react'
import { FolderHeart } from 'lucide-react'
import { Mark } from '../../ui/UI'
import { useModalFocus } from '../../ui/useModalFocus'

// The device guest store is already durable. Naming it keeps the same
// workspace, so IDs, history and local media never need to be copied.
export function GuestExit({
  fr,
  save,
  keep,
  leave,
  close,
}: {
  fr: boolean
  save: () => Promise<void>
  keep: (name: string) => void
  leave: () => void
  close: () => void
}) {
  const [naming, edit] = useState(false)
  const [name, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState(false)
  const t = (en: string, french: string) => (fr ? french : en)
  const ref = useModalFocus()
  return (
    <dialog
      className="guest-retain-dialog"
      ref={ref}
      aria-labelledby="guest-retain-title"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!busy) close()
      }}
    >
      <div className="ss ss-welcome folio" lang={fr ? 'fr' : 'en'}>
        <div className="welcome-sheet">
          <header className="wel-top">
            <Mark size={38} />
            <span className="spacer ws-drag" />
          </header>
          <main className="wel-card" data-welcome-state="guestto">
            <section className="wel-form">
              <FolderHeart className="profile-icon" />
              <h1 id="guest-retain-title">{t('Keep your projects', 'Conserver vos projets')}</h1>
              <form
                className="guest-retain"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!naming) {
                    edit(true)
                    return
                  }
                  if (busy || !name.trim()) return
                  wait(true)
                  warn(false)
                  try {
                    await save()
                    keep(name.trim())
                    close()
                  } catch {
                    wait(false)
                    warn(true)
                  }
                }}
              >
                <p>
                  {t(
                    'Your guest projects are on this device. Save them under a local profile or leave them here for your next visit.',
                    'Vos projets invités sont sur cet appareil. Conservez-les dans un profil local ou retrouvez-les lors de votre prochaine visite.',
                  )}
                </p>
                {naming && (
                  <label>
                    {t('Display name', 'Nom affiché')}
                    <input
                      autoFocus
                      maxLength={28}
                      required
                      value={name}
                      onChange={(e) => set(e.target.value)}
                    />
                  </label>
                )}
                {error && (
                  <p role="alert">
                    {t(
                      'Could not save. Your workspace is still open.',
                      'Enregistrement impossible. Votre espace reste ouvert.',
                    )}
                  </p>
                )}
                <button className="sb dark" type="submit" disabled={busy || (naming && !name.trim())}>
                  {naming
                    ? t('Save and continue', 'Enregistrer et continuer')
                    : t('Save to a profile', 'Enregistrer dans un profil')}
                </button>
                <button className="sb" type="button" disabled={busy} onClick={close}>
                  {t('Return to workspace', 'Retour à l’espace')}
                </button>
                {!naming && (
                  <button type="button" className="sb wel-quiet" onClick={leave}>
                    {t('Leave without naming', 'Quitter sans nommer')}
                  </button>
                )}
              </form>
            </section>
          </main>
        </div>
        <div className="welcome-art" aria-hidden="true" />
      </div>
    </dialog>
  )
}
