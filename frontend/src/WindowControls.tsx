import { useEffect, useRef, useState } from 'react'
import { Minus, Square, Copy, X, CalendarClock } from 'lucide-react'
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
          <Minus />
        </button>
        <button
          title={large ? 'Restore window' : 'Maximise window'}
          onClick={() => void toggle().catch(failure)}
        >
          {large ? <Copy /> : <Square />}
        </button>
        <button title="Close window" className="win-close" onClick={() => void request.current()}>
          <X />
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
