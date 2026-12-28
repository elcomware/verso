import { useEffect, useRef, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { studioFetch } from '../adapters/platform'
import type { WindowPort } from '../ports/host'

interface Props {
  fr: boolean
  host: WindowPort
  save: () => Promise<void>
  busy: boolean
  warn: (message: string) => void
}

// All three desktop hosts render these same buttons. Wails handles window
// movement and hit testing. Only the Go composition root selects this shell.
export default function WindowControls({ host, save, busy, warn, fr }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const keep = useRef<HTMLButtonElement>(null)
  const minimise = t('Minimise window', 'Réduire la fenêtre')
  const close = t('Close window', 'Fermer la fenêtre')
  const [large, setLarge] = useState(false)
  const maximise = large
    ? t('Restore window', 'Restaurer la fenêtre')
    : t('Maximise window', 'Agrandir la fenêtre')
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(0)
  const [closeError, setCloseError] = useState('')
  const closing = useRef(false)
  const failure = (e: unknown) =>
    warn(
      e instanceof Error ? e.message : t('Window action failed.', 'Action impossible sur la fenêtre.'),
    )
  const confirmClose = () => {
    dialog.current?.showModal()
    // Enter should keep the project open, even on a repeated OS close request.
    keep.current?.focus({ preventScroll: true })
  }
  const request = useRef(async () => {})
  request.current = async () => {
    if (busy)
      return warn(
        t(
          'Wait for your export to finish before closing.',
          'Attendez la fin de l’export avant de fermer.',
        ),
      )
    if (closing.current || dialog.current?.open) return
    closing.current = true
    setCloseError('')
    let saved = false
    try {
      await save()
      saved = true
      const result = await studioFetch('/api/deliveries')
      if (!result.ok) throw Error('Could not check the publishing queue. Try closing again.')
      const queue: { auto: boolean; status: string }[] = await result.json()
      const n = queue.filter((d) => d.auto && ['queued', 'sending'].includes(d.status)).length
      if (n) {
        setPending(n)
        confirmClose()
      } else await host.close()
    } catch {
      setCloseError(
        saved
          ? t(
              'Your edits were saved, but Verso could not finish checking the queue or closing the window.',
              'Vos modifications sont enregistrées. Verso n’a pas pu vérifier les publications ou fermer la fenêtre.',
            )
          : t(
              'Verso could not verify the last save.',
              'Verso n’a pas pu vérifier le dernier enregistrement.',
            ),
      )
      confirmClose()
    } finally {
      closing.current = false
    }
  }
  useEffect(() => {
    let disposed = false
    let unsubscribe = () => {}
    const refresh = () =>
      void host
        .maximised()
        .then((v) => {
          if (!disposed) setLarge(v)
        })
        .catch(failure)
    refresh()
    window.addEventListener('resize', refresh)
    host
      .listen(() => void request.current())
      .then((off) => (disposed ? off() : (unsubscribe = off)))
      .catch(failure)
    return () => {
      disposed = true
      unsubscribe()
      window.removeEventListener('resize', refresh)
    }
  }, [host])
  const toggle = async () => {
    await host.toggle()
    setLarge(await host.maximised())
  }
  return (
    <>
      <div
        className="win-controls"
        role="group"
        aria-label={t('Window controls', 'Commandes de fenêtre')}
      >
        <button
          type="button"
          title={minimise}
          aria-label={minimise}
          onClick={() => void host.minimise().catch(failure)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 8.5h11" />
          </svg>
        </button>
        <button
          type="button"
          title={maximise}
          aria-label={maximise}
          onClick={() => void toggle().catch(failure)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {large ? (
              <>
                <rect x="2.5" y="5.5" width="8" height="8" rx="1" />
                <path d="M5.5 3.5v-.25a.75.75 0 0 1 .75-.75h6.5a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75h-.25" />
              </>
            ) : (
              <rect x="3" y="3" width="10" height="10" rx="1" />
            )}
          </svg>
        </button>
        <button
          type="button"
          title={close}
          aria-label={close}
          className="win-close"
          onClick={() => void request.current()}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m3.25 3.25 9.5 9.5m0-9.5-9.5 9.5" />
          </svg>
        </button>
      </div>
      <dialog
        ref={dialog}
        className="win-confirm"
        aria-labelledby="exit-title"
        aria-describedby="exit-details"
        lang={fr ? 'fr' : 'en'}
      >
        <CalendarClock aria-hidden />
        <h2 id="exit-title">
          {closeError
            ? t('Close without verification?', 'Fermer sans vérification ?')
            : t('Keep automatic posting active?', 'Maintenir les publications automatiques ?')}
        </h2>
        <p id="exit-details">
          {closeError
            ? closeError +
              t(
                ' Keep Verso open to make an editable backup. Closing pauses queued posts on this device.',
                ' Gardez Verso ouvert pour créer une sauvegarde modifiable. Fermer suspend la file de publication sur cet appareil.',
              )
            : fr
              ? (pending === 1
                  ? 'Une publication automatique est en attente.'
                  : pending + ' publications automatiques sont en attente.') +
                ' Fermer Verso suspend la file sur cet appareil. Des publications risquent d’être retardées ou manquées.'
              : pending +
                ' automatic ' +
                (pending === 1 ? 'post is' : 'posts are') +
                ' pending. Closing Verso stops this device’s publishing queue. Deliveries can be delayed or missed.'}
        </p>
        <div className="win-actions">
          <button
            type="button"
            onClick={() => {
              if (closing.current || busy) return
              closing.current = true
              dialog.current?.close()
              void host
                .close()
                .catch(failure)
                .finally(() => {
                  closing.current = false
                })
            }}
          >
            {t('Close anyway', 'Fermer quand même')}
          </button>
          <button type="button" ref={keep} className="gold" onClick={() => dialog.current?.close()}>
            {t('Keep open', 'Garder ouvert')}
          </button>
        </div>
      </dialog>
    </>
  )
}
