import { useEffect, useRef, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { studioFetch, type WindowPort } from './platform'

interface Props {
  host: WindowPort
  save: () => Promise<void>
  busy: boolean
  warn: (message: string) => void
}

// All three desktop hosts render these same buttons. Wails handles window
// movement and hit testing. Only the Go composition root selects this shell.
export default function WindowControls({ host, save, busy, warn }: Props) {
  const [large, setLarge] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(0)
  const [closeError, setCloseError] = useState('')
  const closing = useRef(false)
  const failure = (e: unknown) => warn(e instanceof Error ? e.message : 'Window action failed.')
  const request = useRef(async () => {})
  request.current = async () => {
    if (busy) return warn('Wait for your export to finish before closing.')
    if (closing.current || dialog.current?.open) return
    closing.current = true
    setCloseError('')
    try {
      await save()
      const result = await studioFetch('/api/deliveries')
      if (!result.ok) throw Error('Could not check the publishing queue. Try closing again.')
      const queue: { auto: boolean; status: string }[] = await result.json()
      const n = queue.filter((d) => d.auto && ['queued', 'sending'].includes(d.status)).length
      if (n) {
        setPending(n)
        dialog.current?.showModal()
      } else await host.close()
    } catch (e) {
      setCloseError(e instanceof Error ? e.message : 'Unable to verify the last save.')
      dialog.current?.showModal()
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
      <div className="win-controls" role="group" aria-label="Window controls">
        <button title="Minimise window" onClick={() => void host.minimise().catch(failure)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5h11" /></svg>
        </button>
        <button
          title={large ? 'Restore window' : 'Maximise window'}
          onClick={() => void toggle().catch(failure)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {large ? (
              <>
                <rect x="2.5" y="5.5" width="8" height="8" rx="1" />
                <path d="M5.5 3.5v-.25a.75.75 0 0 1 .75-.75h6.5a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75h-.25" />
              </>
            ) : <rect x="3" y="3" width="10" height="10" rx="1" />}
          </svg>
        </button>
        <button title="Close window" className="win-close" onClick={() => void request.current()}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.25 3.25 9.5 9.5m0-9.5-9.5 9.5" /></svg>
        </button>
      </div>
      <dialog ref={dialog} className="win-confirm" aria-labelledby="exit-title">
        <CalendarClock />
        <h2 id="exit-title">
          {closeError ? 'Close without verification?' : 'Keep automatic posting active?'}
        </h2>
        <p>
          {closeError ? (
            closeError +
            ' Keep the app open and export an editable project to protect your work. Closing also stops any queued posts.'
          ) : (
            <>
              {pending} automatic {pending === 1 ? 'post is' : 'posts are'} pending. Closing Social Studio
              stops this device’s publishing queue. Deliveries can be delayed or missed.
            </>
          )}
        </p>
        <button
          onClick={() => {
            dialog.current?.close()
            void host.close().catch(failure)
          }}
        >
          Close anyway
        </button>
        <button className="gold" autoFocus onClick={() => dialog.current?.close()}>
          Keep open
        </button>
      </dialog>
    </>
  )
}
