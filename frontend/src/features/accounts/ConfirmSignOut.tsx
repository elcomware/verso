import { useEffect, useRef, useState } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { pendingDelivery } from '../planner/pendingDelivery'
import { ExitPrompt } from '../../ui/ExitPrompt'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { Dialog } from '../../ui/UI'
import type { Status } from '../plans/Billing'
import './confirmSignOut.css'

// The caller retains its host-specific save and logout transaction. Opening
// or dismissing this prompt must never change the session or the queue.
export function ConfirmSignOut({
  status,
  close,
  confirm,
  save,
}: {
  status: Status
  close: () => void
  save: () => Promise<void>
  confirm: (guardedSave: () => Promise<void>) => Promise<unknown>
}) {
  const { fr, can } = usePolicy()
  const inspect = features.planner && can('jobs.read')
  const [pending, count] = useState<number | null>(inspect ? null : 0)
  useEffect(() => {
    if (!inspect) return
    let live = true
    const controller = new AbortController()
    void pendingDelivery(controller.signal).then(
      n => { if (live) count(n) },
      () => { if (live) count(-1) },
    )
    return () => {
      live = false
      controller.abort()
    }
  }, [inspect])
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(false)
  const lock = useRef(false)
  const dismiss = () => { if (!lock.current) close() }
  async function run() {
    if (lock.current || pending === null) return
    lock.current = true
    wait(true)
    let unsaved = false
    try {
      await confirm(async () => {
        try {
          await save()
        } catch (error) {
          unsaved = true
          throw error
        }
      })
    } finally {
      lock.current = false
      wait(false)
      if (unsaved) fail(true)
      else close()
    }
  }
  if (failed) return <div className="sign-out-layer">
    <ExitPrompt issue="signout" fr={fr} stay={dismiss} busy={busy} proceed={() => void run()} />
  </div>
  const t = (en: string, french: string) => (fr ? french : en)
  const cancel = t('Cancel', 'Annuler')
  return (
    <div className="ss folio sign-out-layer">
      <Dialog
        title={t('Sign out of Verso?', 'Se déconnecter de Verso ?')}
        width={456}
        close={dismiss}
        closeLabel={t('Close', 'Fermer')}
      >
        <div className="sign-out-prompt">
          <strong>
            <UserRound size={18} />
            {status.localProfile?.email || status.email || t('Current account', 'Compte actuel')}
          </strong>
          <p>
            {t(
              'Your work will be saved before you sign out. Sync will pause until you sign in again.',
              'Votre travail sera enregistré avant la déconnexion. La synchronisation reprendra à votre retour.',
            )}
          </p>
          {pending !== 0 && (
            <p role="status">
              {pending === null
                ? t('Checking scheduled posts…', 'Vérification des publications…')
                : pending < 0
                  ? t(
                      'Could not check scheduled posts. Signing out may interrupt publishing.',
                      'Vérification impossible. La déconnexion peut interrompre la publication.',
                    )
                  : t(
                      pending === 1
                        ? '1 automatic post pending.'
                        : pending + ' automatic posts pending.',
                      pending === 1
                        ? '1 publication automatique en attente.'
                        : pending + ' publications automatiques en attente.',
                    ) +
                    ' ' +
                    t('Signing out may delay delivery.', 'La déconnexion peut retarder l’envoi.')}
            </p>
          )}
          <footer>
            <button className="sb" type="button" disabled={busy} onClick={dismiss}>
              {cancel}
            </button>
            <button
              className="sb dark"
              type="button"
              disabled={busy || pending === null}
              onClick={() => void run()}
            >
              <LogOut size={16} />
              {t('Sign out', 'Se déconnecter')}
            </button>
          </footer>
        </div>
      </Dialog>
    </div>
  )
}
