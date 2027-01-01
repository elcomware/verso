import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExitPrompt, type ExitIssue } from '../ui/ExitPrompt'
import { pendingDelivery } from '../features/planner/pendingDelivery'
import { usePolicy } from './Policy'
import { features } from './release'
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
  const {can} = usePolicy()
  const inspect = features.planner && can('jobs.read')
  const minimise = t('Minimise window', 'Réduire la fenêtre')
  const close = t('Close window', 'Fermer la fenêtre')
  const [large, setLarge] = useState(false)
  // A full-window writing board is a top-layer dialog: the workspace behind
  // it is inert. Move the existing chrome, not its close-guard subscription.
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const refresh = () => {
      const slots = document.querySelectorAll<HTMLElement>(
        'dialog[open] [data-native-window-slot]',
      )
      setSlot(slots[slots.length - 1] || null)
    }
    const observer = new MutationObserver(refresh)
    observer.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['open']})
    refresh()
    return () => observer.disconnect()
  }, [])
  const maximise = large
    ? t('Restore window', 'Restaurer la fenêtre')
    : t('Maximise window', 'Agrandir la fenêtre')
  const [issue, prompt] = useState<ExitIssue>()
  const [pending, setPending] = useState(0)
  const active = useRef<AbortController | null>(null)
  const closing = useRef(false)
  const failure = (e: unknown) =>
    warn(
      e instanceof Error ? e.message : t('Window action failed.', 'Action impossible sur la fenêtre.'),
    )
  const request = useRef(async () => {})
  async function leave(confirmed = false) {
    if (closing.current) return
    if (busy) {
      prompt(undefined)
      return warn(t('Wait for your export to finish before closing.',
        'Attendez la fin de l’export avant de fermer.'))
    }
    if (document.querySelector('dialog[open][data-unsaved-draft="true"]')) {
      prompt('draft')
      return
    }
    if (document.querySelector('dialog[open][data-unsaved-copy="true"]')) {
      prompt('copy')
      return
    }
    closing.current = true
    const controller = new AbortController()
    active.current = controller
    const {signal} = controller
    prompt('checking')
    try {
      try {
        await save()
      } catch {
        if (!signal.aborted) prompt('save')
        return
      }
      if (signal.aborted) return
      if (!confirmed && inspect) {
        try {
          const n = await pendingDelivery(signal)
          if (signal.aborted) return
          if (n > 0) {
            setPending(n)
            prompt('queue')
            return
          }
        } catch {
          if (!signal.aborted) prompt('unknown')
          return
        }
      }
      await host.close()
      prompt(undefined)
    } catch (e) {
      prompt(undefined)
      failure(e)
    } finally {
      closing.current = false
      active.current = null
    }
  }
  request.current = async () => { if (!issue) await leave() }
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
      active.current?.abort()
      unsubscribe()
      window.removeEventListener('resize', refresh)
    }
  }, [host])
  const toggle = async () => {
    await host.toggle()
    setLarge(await host.maximised())
  }
  const chrome = (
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
  )
  return (
    <>
      {slot ? createPortal(chrome, slot) : chrome}
      {issue && createPortal(
        <ExitPrompt issue={issue} count={pending} fr={fr} stay={() => prompt(undefined)}
          proceed={() => void leave(issue === 'queue' || issue === 'unknown')} />,
        document.body,
      )}
    </>
  )
}
