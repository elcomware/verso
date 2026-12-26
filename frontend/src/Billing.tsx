import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, X, Cloud, RefreshCw, Server } from 'lucide-react'
import { studioFetch, projectSyncState, native, desktop, openCheckout, validCheckout } from './platform'
import './billing.css'
import { isTier, planName, type Plan, type Tier } from './plans'
import { usePolicy } from './Policy'
import { PlanList } from './PlanList'
import { PlanAdmin } from './PlanAdmin'
type Status = {
  deviceLimit?: number
  devicesUsed?: number
  projectSync?: boolean
  packs?: Record<string, string>
  annualMode?: boolean
  redeem?: string[]
  annual?: Record<string, import('./pro/PackOffers').Annual>
  matrix?: import('./plans').Matrix
  policyVersion?: number
  planOwner?: boolean
  accountEnabled?: boolean
  server?: string
  editableServer?: boolean
  signedIn?: boolean
  email?: string
  device?: string
  checkout?: string
  tier: Tier
  checkoutTier?: Tier
  configured: boolean
  activated?: boolean
  sandbox?: boolean
  needsKey?: boolean
  preview?: boolean
  expiresAt?: string
  error?: string
}
const free: Status = { tier: 'free', configured: false }
type Action = '' | 'activate' | 'deactivate' | 'request' | 'verify' | 'logout'
type Save = () => Promise<void>
export function useAccess() {
  const [status, set] = useState<Status>(free)
  const [trial, setTrial] = useState<Plan>('Ultimate')
  const [pending, wait] = useState(false)
  const [reason, explain] = useState('')
  const running = useRef(false)
  async function check(action: Action = '', fields: Record<string, string> = {}, save?: Save) {
    if (running.current) return false
    running.current = true
    wait(true)
    try {
      const account = action === 'request' || action === 'verify' || action === 'logout'
      const switching = action === 'verify' || action === 'logout'
      if (switching) {
        try {
          if (!save) throw Error()
          await save()
        } catch {
          set((current) => ({
            ...current,
            error: 'Could not save this project. Resolve the save error before changing accounts.',
          }))
          return false
        }
      }
      const result = await studioFetch(
        account ? '/api/account/' + action : '/api/billing' + (action ? '/' + action : ''),
        action
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(fields),
            }
          : { cache: 'no-store' },
      )
      const data = await result.json()
      if (!isTier(data?.tier) || typeof data?.configured !== 'boolean') {
        set((current) => ({
          ...(action
            ? current
            : {
                ...current,
                tier: 'free' as const,
                preview: false,
                packs: undefined,
                annual: undefined,
                redeem: undefined,
              }),
          error: data?.error || 'Plan information is unavailable. Try again.',
        }))
        return false
      }
      if (switching && result.ok) {
        if (data.error) window.alert(data.error)
        location.reload()
        return true
      }
      set({
        ...data,
        server: result.headers.get('X-Studio-Server') ?? undefined,
        editableServer: result.headers.get('X-Studio-Server-Editable') === 'true',
      })
      return result.ok
    } catch {
      set((current) => ({
        ...current,
        tier: 'free',
        packs: undefined,
        annual: undefined,
        redeem: undefined,
        preview: false,
        error: 'Could not reach Studio. Check your connection and try again.',
      }))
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
  useEffect(() => {
    const deadlines = Object.values(status.packs ?? {})
      .map(Date.parse)
      .filter(Number.isFinite)
    if (!deadlines.length) return
    const ms = Math.min(...deadlines) - Date.now()
    if (ms > 2147483647) return
    const timer = window.setTimeout(
      () =>
        set((prev) =>
          prev === status
            ? {
                ...prev,
                packs: Object.fromEntries(
                  Object.entries(prev.packs ?? {}).filter(([, end]) => Date.parse(end) > Date.now()),
                ),
              }
            : prev,
        ),
      Math.max(0, ms),
    )
    return () => clearTimeout(timer)
  }, [status])
  useEffect(() => {
    if (!status.expiresAt || status.tier === 'free') return
    const remaining = Date.parse(status.expiresAt) - Date.now()
    if (remaining > 2_147_000_000 || !Number.isFinite(remaining)) return
    const timer = window.setTimeout(
      () => set((prev) => (prev === status ? { ...prev, tier: 'free' } : prev)),
      Math.max(0, remaining),
    )
    return () => clearTimeout(timer)
  }, [status])
  // Only an unconfigured private preview can simulate another plan.
  const preview = status.preview && !status.configured && !status.signedIn ? setTrial : undefined
  const current: Plan = preview
    ? trial
    : status.expiresAt && !(Date.parse(status.expiresAt) > Date.now())
      ? 'Free'
      : planName(status.tier)
  const label = preview ? current + ' preview' : current
  return { current, preview, status, check, pending, label, reason, explain }
}
type Access = ReturnType<typeof useAccess>
export function PlanButton({ access, open }: { access: Access; open: () => void }) {
  const label = access.status.accountEnabled && !access.status.signedIn ? 'Sign in' : access.label
  return (
    <button
      className="plan-button"
      title="Studio plan"
      aria-label={'Studio plan · ' + label}
      onClick={open}
    >
      <BadgeCheck />
      <span>{label}</span>
    </button>
  )
}
export function PlanDialog({ access, close, save }: { access: Access; close: () => void; save: Save }) {
  const { status: s, label, check, pending, reason } = access
  const [admin, manage] = useState(false)
  const [key, write] = useState('')
  const [offer, choose] = useState('')
  const { fr, owned } = usePolicy()
  const eligible = (s.redeem ?? [])
    .filter((k) => !owned[k] && (!s.activated || k.startsWith('pack.')))
    .sort()
  const target = eligible.includes(offer) ? offer : ''
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [release, confirmRelease] = useState(false)
  const [unlink, confirmUnlink] = useState(false)
  const direct = (!native || desktop) && !/^(android|ios)$/i.test(s.device ?? '')
  const [checkoutError, fail] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, inform] = useState('')
  const [origin, setOrigin] = useState('')
  async function releaseDevices() {
    if (busy || pending || !release) return
    setBusy(true)
    inform('')
    try {
      const response = await studioFetch('/api/account/logout-others', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!response.ok || !(await response.json()).ok) throw Error()
      confirmRelease(false)
      inform(fr ? 'Autres appareils déconnectés.' : 'Other devices signed out.')
      await check()
    } catch {
      inform(fr ? 'Déconnexion non confirmée. Réessayez.' : 'Could not confirm sign-out. Try again.')
    } finally {
      setBusy(false)
    }
  }
  async function connect(target?: string) {
    if (busy || pending) return
    setBusy(true)
    inform('')
    try {
      await save()
      const result = await studioFetch(
        target === undefined ? '/api/project-sync' : '/api/account/server',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(target === undefined ? {} : { origin: target.trim() }),
        },
      )
      if (!result.ok)
        throw Error(
          target === undefined
            ? 'Could not sync. Check your account and connection.'
            : 'Use a trusted HTTPS address without a path, credentials or query.',
        )
      const data = await result.json()
      if (target === undefined && data.state !== 'synced') {
        inform(
          data.state === 'conflict'
            ? 'Another device is editing this project. Try again to keep both versions.'
            : 'Sync pending. Your local projects are safe. Retry when connected.',
        )
        return
      }
      if (target !== undefined && !data.saved) throw Error('Could not save the server setting.')
      if (target === undefined) location.hash = 'projects'
      location.reload()
    } catch (e) {
      inform((e as Error).message || 'Could not complete the request. Try again.')
    } finally {
      setBusy(false)
    }
  }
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
        if (!pending && !busy) close()
      }}
    >
      <div className="section">
        <h2>{s.accountEnabled ? (fr ? 'Compte et abonnement' : 'Account and plan') : 'Studio plan'}</h2>
        <button disabled={pending || busy} title="Close plan" onClick={close}>
          <X />
        </button>
      </div>
      <div className="plan-current">
        <BadgeCheck />
        <strong>{label}</strong>
        {s.configured && s.sandbox && <b>Sandbox</b>}
        {s.expiresAt && <span>Until {new Date(s.expiresAt).toLocaleDateString()}</span>}
      </div>
      {s.planOwner && (
        <button className="lineBtn" onClick={() => manage(true)}>
          Manage plan settings
        </button>
      )}
      {admin && s.planOwner && <PlanAdmin close={() => manage(false)} refresh={() => check()} />}
      {reason && <div>{reason}</div>}
      {access.preview && (
        <>
          <small>
            Try a plan for this session. No payment is taken. Existing designs stay editable.
          </small>
          <PlanList compact current={access.current} preview={access.preview} />
        </>
      )}
      {s.editableServer && !s.signedIn && (
        <section className="studio-account server-settings" aria-label="Account server">
          <div className="account-identity">
            <strong>
              <Server size={15} /> Account server
            </strong>
            {s.server && (
              <button className="lineBtn" disabled={busy || pending} onClick={() => void connect('')}>
                Disconnect
              </button>
            )}
          </div>
          {s.server ? (
            <small>{s.server}</small>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (origin.trim()) void connect(origin)
              }}
            >
              <small>
                Use a trusted Social Studio account server. It verifies your email and checks your plan.
              </small>
              <label className="field">
                Server address
                <input
                  type="url"
                  required
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="https://studio.example.org"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                />
              </label>
              <button disabled={busy || pending || !origin.trim()} className="lineBtn gold">
                {busy ? 'Saving…' : 'Use this server'}
              </button>
            </form>
          )}
        </section>
      )}
      {message && <small role="status">{message}</small>}
      {s.accountEnabled && (
        <section className="studio-account" aria-label="Studio account">
          {s.signedIn ? (
            <>
              <div className="account-identity">
                <strong>{s.email}</strong>
                <button
                  className="lineBtn"
                  disabled={pending || busy}
                  onClick={() => void check('logout', {}, save)}
                >
                  Sign out on this device
                </button>
              </div>
              {s.deviceLimit && (
                <div className="account-identity">
                  <strong>
                    {fr ? 'Appareils connectés' : 'Signed-in devices'} · {s.devicesUsed} /{' '}
                    {s.deviceLimit}
                  </strong>
                  {(s.devicesUsed ?? 0) > 1 && !release && (
                    <button
                      className="lineBtn"
                      disabled={busy || pending}
                      onClick={() => confirmRelease(true)}
                    >
                      {fr ? 'Déconnecter les autres appareils' : 'Sign out other devices'}
                    </button>
                  )}
                </div>
              )}
              {release && (
                <div className="account-unlink">
                  <small>
                    {fr
                      ? 'Les autres appareils devront se reconnecter. Leurs fichiers locaux resteront sur place.'
                      : 'Other devices will need to sign in again. Their local projects will stay on those devices.'}
                  </small>
                  <div className="account-actions">
                    <button className="lineBtn" disabled={busy} onClick={() => confirmRelease(false)}>
                      {fr ? 'Annuler' : 'Cancel'}
                    </button>
                    <button
                      className="lineBtn"
                      disabled={busy || pending}
                      onClick={() => void releaseDevices()}
                    >
                      {fr ? 'Confirmer la déconnexion' : 'Confirm sign-out'}
                    </button>
                  </div>
                </div>
              )}
              {s.projectSync && (
                <div className="server-settings">
                  <div className="account-identity">
                    <strong>
                      <Cloud size={16} /> Project sync
                    </strong>
                    <button
                      className="lineBtn"
                      disabled={busy || pending}
                      onClick={() => void connect()}
                    >
                      <RefreshCw size={15} />
                      {busy ? 'Syncing…' : 'Sync now'}
                    </button>
                  </div>
                  {s.server && <small>{s.server}</small>}
                  <small>
                    {projectSyncState() === 'pending'
                      ? 'Changes are waiting for a connection. '
                      : projectSyncState() === 'conflict'
                        ? 'Two versions are waiting. '
                        : ''}
                    Sync now opens Projects and keeps both versions if another device edited the same
                    design.
                  </small>
                </div>
              )}
            </>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (pending) return
                const address = email.trim()
                if (sent) {
                  await check('verify', { email: address, code }, save)
                  setCode('')
                } else if (await check('request', { email: address })) {
                  setSent(true)
                }
              }}
            >
              {sent ? (
                <>
                  <small role="status">Check {email.trim()} for a code. It expires in 10 minutes.</small>
                  <label className="field">
                    8-digit code
                    <input
                      required
                      autoFocus
                      disabled={pending}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{8}"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    />
                  </label>
                  <div className="account-actions">
                    <button className="lineBtn gold" disabled={pending || code.length !== 8}>
                      {pending ? 'Signing in…' : 'Sign in'}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      className="lineBtn"
                      onClick={() => {
                        setSent(false)
                        setCode('')
                      }}
                    >
                      Change email or resend
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <small>
                    {fr
                      ? 'Utilisez l’adresse de facturation pour retrouver vos achats. Le premier code validé crée votre compte.'
                      : 'Use your purchase email to restore your plan. Your first verified code creates your account.'}
                  </small>
                  <label className="field">
                    Account email
                    <input
                      required
                      type="email"
                      disabled={pending}
                      autoComplete="email"
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <button className="lineBtn gold" disabled={pending || !email.trim()}>
                    {pending ? 'Sending…' : 'Send sign-in code'}
                  </button>
                </>
              )}
            </form>
          )}
          <small>
            {s.projectSync
              ? fr
                ? 'Seuls les projets sélectionnés sont synchronisés.'
                : 'Only projects you select can sync with this account.'
              : fr
                ? 'Votre abonnement suit votre compte. Le service de licences ne reçoit ni vos projets ni vos fichiers multimédias.'
                : 'Your plan follows your account. Projects and media stay outside the licensing service.'}{' '}
            {fr
              ? 'Vos projets invités réapparaissent à la déconnexion.'
              : 'Guest projects reappear when you sign out.'}
          </small>
        </section>
      )}
      {Object.entries(owned).map(([name, end]) => (
        <div className="plan-current" key={name}>
          <BadgeCheck />
          <strong>{name.slice(5)}</strong>
          <span>
            {fr ? 'Pack annuel jusqu’au' : 'Annual pack until'} {new Date(end).toLocaleDateString()}
          </span>
        </div>
      ))}
      {s.error && <p role="alert">{s.error}</p>}
      {!access.preview && <PlanList compact current={access.current} />}
      <small>
        Automatic posting requires a supported connection, approval and a running host. You can always
        export an editable backup.
      </small>
      {s.configured && direct && (!s.accountEnabled || s.signedIn) && (
        <>
          {!s.activated && !s.sandbox && s.checkout && validCheckout(s.checkout) && (
            <button
              className="lineBtn"
              onClick={() =>
                void openCheckout(s.checkout!).catch(() => fail('Could not open your browser.'))
              }
            >
              Review {s.checkoutTier ? planName(s.checkoutTier) : 'subscription'} pricing on Freemius ↗
            </button>
          )}
          {checkoutError && <p role="alert">{checkoutError}</p>}
          {s.activated &&
            !s.needsKey &&
            (s.accountEnabled && unlink ? (
              <div className="account-unlink">
                <strong>Unlink this licence from all devices?</strong>
                <small>
                  Plan access will end on this account. Billing continues. Separate packs stay linked.
                </small>
                <div className="account-actions">
                  <button className="lineBtn" disabled={pending} onClick={() => confirmUnlink(false)}>
                    Keep licence
                  </button>
                  <button
                    className="lineBtn"
                    disabled={pending}
                    onClick={async () => {
                      if (await check('deactivate')) confirmUnlink(false)
                    }}
                  >
                    Confirm unlink
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="lineBtn"
                disabled={pending}
                onClick={() => (s.accountEnabled ? confirmUnlink(true) : void check('deactivate'))}
              >
                {s.accountEnabled ? 'Unlink licence on all devices' : 'Deactivate this installation'}
              </button>
            ))}
          {(s.annualMode ? eligible.length > 0 : !s.activated || s.needsKey) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!pending && key.trim() && (!s.annualMode || target)) {
                  void check('activate', { key: key.trim(), ...(s.annualMode ? { offer: target } : {}) })
                  write('')
                }
              }}
            >
              {s.annualMode && (
                <label className="field">
                  {fr ? 'Offre annuelle' : 'Annual purchase'}
                  <select
                    required
                    value={target}
                    onChange={(e) => {
                      choose(e.target.value)
                      write('')
                    }}
                  >
                    <option value="">{fr ? 'Choisir une offre' : 'Select your plan or pack'}</option>
                    {eligible.map((k) => (
                      <option key={k} value={k}>
                        {k.startsWith('pack.') ? k.slice(5) : planName(k)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                {s.needsKey
                  ? 'Re-enter the original licence key'
                  : fr
                    ? 'Clé de licence Freemius'
                    : 'Freemius licence key'}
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
                {s.sandbox ? (fr ? 'Utilisez une clé de test. ' : 'Only use a test licence. ') : ''}
                {s.accountEnabled
                  ? fr
                    ? 'Utilisez la clé associée à votre adresse de facturation. Studio la vérifie pour tous vos appareils.'
                    : 'Use the key purchased with your account email. Studio verifies it with Freemius for all your devices.'
                  : 'Activation sends your key and installation ID to Freemius. You may need the key again after a restart.'}
              </small>
              {s.annualMode && (
                <small>
                  {fr
                    ? 'Clé perdue ? Consultez vos courriers indésirables ou demandez un nouvel envoi au support avec votre adresse de facturation.'
                    : 'Missing your key? Check spam or request a resend from support with your billing email.'}
                </small>
              )}
              <button
                className="lineBtn gold"
                disabled={pending || !key.trim() || (s.annualMode && !target)}
              >
                {pending
                  ? 'Checking…'
                  : s.accountEnabled
                    ? fr
                      ? 'Associer la licence au compte'
                      : 'Link licence to account'
                    : 'Activate licence'}
              </button>
            </form>
          )}
        </>
      )}
      {!s.preview && (
        <button className="lineBtn" disabled={pending} onClick={() => void check()}>
          {fr ? 'Actualiser l’offre' : 'Refresh plan'}
        </button>
      )}
    </dialog>
  )
}
