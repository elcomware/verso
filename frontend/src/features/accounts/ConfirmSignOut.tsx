import { useEffect, useState } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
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
}: {
  status: Status
  close: () => void
  confirm: () => void
}) {
  const { fr, can } = usePolicy()
  const inspect = features.planner && can('jobs.read')
  const [pending, count] = useState<number | null>(inspect ? null : 0)
  useEffect(() => {
    if (!inspect) return
    let live = true
    const controller = new AbortController()
    const timeout = setTimeout(() => {
      controller.abort()
      if (live) count(-1)
    }, 7000)
    void studioFetch('/api/deliveries', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error()
        const jobs: { auto: boolean; status: string }[] = await res.json()
        const total = jobs.filter((job) => job.auto && ['queued', 'sending'].includes(job.status)).length
        if (live) count(total)
      })
      .catch(() => {
        if (live) count(-1)
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      live = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [inspect])
  const t = (en: string, french: string) => (fr ? french : en)
  const cancel = t('Cancel', 'Annuler')
  return (
    <div className="ss folio sign-out-layer">
      <Dialog
        title={t('Sign out of Verso?', 'Se déconnecter de Verso ?')}
        width={456}
        close={close}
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
            <button className="sb" type="button" onClick={close}>
              {cancel}
            </button>
            <button
              className="sb dark"
              type="button"
              disabled={pending === null}
              onClick={() => {
                close()
                confirm()
              }}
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
