import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, X } from 'lucide-react'
import { studioFetch, native, desktop, openCheckout, validCheckout } from './platform'
import './billing.css'
type Status = {
  checkout?: string
  tier: 'free' | 'pro'
  configured: boolean
  activated?: boolean
  sandbox?: boolean
  needsKey?: boolean
  preview?: boolean
  expiresAt?: string
  error?: string
}
const free: Status = { tier: 'free', configured: false }
export function useAccess() {
  const [status, set] = useState<Status>(free)
  const [pending, wait] = useState(false)
  const [reason, explain] = useState('')
  const running = useRef(false)
  async function check(action: '' | 'activate' | 'deactivate' = '', key = '') {
    if (running.current) return false
    running.current = true
    wait(true)
    try {
      const result = await studioFetch(
        '/api/billing' + (action ? '/' + action : ''),
        action
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(action === 'activate' ? { key } : {}),
            }
          : { cache: 'no-store' },
      )
      const data = await result.json()
      if (!['pro', 'free'].includes(data?.tier) || typeof data?.configured !== 'boolean') {
        set({ ...free, error: data?.error || 'Plan information is unavailable. Try again.' })
        return false
      }
      set(data)
      return result.ok && (data.tier === 'pro' || data.preview === true)
    } catch {
      set({ ...free, error: 'Could not check your plan. Your designs are still available.' })
      return false
    } finally {
      running.current = false
      wait(false)
    }
  }
  useEffect(() => {
    void check()
    const timer = window.setInterval(() => {
      if (!document.hidden) void check()
    }, 60_000)
    const visible = () => {
      if (!document.hidden) void check()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  const enabled =
    status.preview === true ||
    (status.tier === 'pro' && (!status.expiresAt || Date.parse(status.expiresAt) > Date.now()))
  const label = status.preview ? 'Alpha preview' : enabled ? 'Pro' : 'Free'
  return { enabled, status, check, pending, label, reason, explain }
}
type Access = ReturnType<typeof useAccess>
export function PlanButton({ access, open }: { access: Access; open: () => void }) {
  return (
    <button
      className="plan-button"
      title="Studio plan"
      aria-label={'Studio plan · ' + access.label}
      onClick={open}
    >
      <BadgeCheck />
      <span>{access.label}</span>
    </button>
  )
}
export function PlanDialog({ access, close }: { access: Access; close: () => void }) {
  const { status: s, label, check, pending, reason } = access
  const [key, write] = useState('')
  const [checkoutError, fail] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="dialog billing"
      aria-label="Studio plan"
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) close()
      }}
    >
      <div className="section">
        <h2>Studio plan</h2>
        <button disabled={pending} title="Close plan" onClick={close}>
          <X />
        </button>
      </div>
      <div className="plan-current">
        <BadgeCheck />
        <strong>{label}</strong>
        {s.configured && s.sandbox && <b>Sandbox</b>}
        {s.expiresAt && <span>Until {new Date(s.expiresAt).toLocaleDateString()}</span>}
      </div>
      {reason && <div>{reason}</div>}
      {s.preview && (
        <div>All tools are open for this private test. No payment or subscription is required.</div>
      )}
      <table>
        <thead>
          <tr>
            <th>Included</th>
            <th>Free</th>
            <th>Pro</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Tools & built-in backgrounds</th>
            <td>All</td>
            <td>All</td>
          </tr>
          <tr>
            <th>Carousel length</th>
            <td>Up to 5</td>
            <td>Up to 20</td>
          </tr>
          <tr>
            <th>Image & project exports</th>
            <td>Yes</td>
            <td>Yes</td>
          </tr>
          <tr>
            <th>Publishing</th>
            <td>Manual</td>
            <td>Auto¹</td>
          </tr>
          <tr>
            <th>Motion MP4</th>
            <td>—</td>
            <td>H.264²</td>
          </tr>
        </tbody>
      </table>
      <small>
        ¹ Single images on supported accounts with your approval. Keep the host running. ² Requires a
        compatible encoder.
      </small>
      {s.configured && (!native || desktop) && (
        <>
          {!s.activated && !s.sandbox && s.checkout && validCheckout(s.checkout) && (
            <button
              className="lineBtn"
              onClick={() =>
                void openCheckout(s.checkout!).catch(() => fail('Could not open your browser.'))
              }
            >
              Review Pro prices on Freemius ↗
            </button>
          )}
          {checkoutError && <p role="alert">{checkoutError}</p>}
          {s.activated && !s.needsKey ? (
            <button className="lineBtn" disabled={pending} onClick={() => void check('deactivate')}>
              Deactivate this installation
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!pending && key.trim()) {
                  void check('activate', key.trim())
                  write('')
                }
              }}
            >
              <label className="field">
                {s.needsKey ? 'Re-enter the original licence key' : 'Freemius licence key'}
                <input
                  required
                  type="password"
                  autoComplete="off"
                  value={key}
                  maxLength={1024}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <small>
                {s.sandbox ? 'Only use a test licence. ' : ''}Activation sends your key and installation ID
                to Freemius. You may need the key again after a restart.
              </small>
              <button className="lineBtn gold" disabled={pending || !key.trim()}>
                {pending ? 'Checking…' : 'Activate licence'}
              </button>
            </form>
          )}
        </>
      )}
      {s.error && <p role="alert">{s.error}</p>}
      {!s.preview && (
        <button className="lineBtn" disabled={pending} onClick={() => void check()}>
          Refresh plan
        </button>
      )}
    </dialog>
  )
}
