import { features } from '../release'
import { closeOtherReviews } from '../../pro/reviewPreviews'
import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, X, Cloud, RefreshCw, Server } from 'lucide-react'
import { studioFetch, projectSyncState, native, desktop, openCheckout, validCheckout } from '../../platform'
import './billing.css'
import { isTier, planName, type Plan, type Tier } from './plans'
import { usePolicy } from '../../Policy'
import { PlanList } from './PlanList'
import { GoogleAccount } from '../google/GoogleAccount'
import { PackRecovery, type Issue } from '../packs/PackRecovery'
import { PlanAdmin } from './PlanAdmin'
export type Status = {
  googleOnly?: boolean
  localGoogle?: boolean
  localProfile?: { id: string; email: string }
  organisationId?: string
  workspace?: import('../../workspaceAccess').WorkspaceGrant
  accountId?: string
  deviceLimit?: number
  devicesUsed?: number
  projectSync?: boolean
  packs?: Record<string, string>
  packIssues?: Record<string, Issue>
  annualMode?: boolean
  redeem?: string[]
  annual?: Record<string, import('../packs/PackOffers').Annual>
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
const messagesFR = new Map([
  ['Check the account details and try again.', 'Vérifiez les informations du compte et réessayez.'],
  ['Sign in again or request a new code.', 'Reconnectez-vous ou demandez un nouveau code.'],
  ['This action is unavailable on this device.', 'Cette action est indisponible sur cet appareil.'],
  ['Check the current account and subscription link.', 'Vérifiez le compte et l’abonnement associé.'],
  ['Check your key, plan and billing email.', 'Vérifiez la clé, l’offre et l’adresse de facturation.'],
  [
    'All device slots are in use. Sign out on another device and request a new code.',
    'Limite d’appareils atteinte. Déconnectez un autre appareil et demandez un nouveau code.',
  ],
  ['Please wait before trying again.', 'Patientez avant de réessayer.'],
  ['Could not open your private workspace.', 'Impossible d’ouvrir votre espace privé.'],
  [
    'Account service unavailable. Try again shortly.',
    'Service de comptes indisponible. Réessayez dans quelques instants.',
  ],
  ['The linked subscription is no longer active.', 'L’abonnement associé a expiré ou a été désactivé.'],
  [
    'Sign in again to open your account workspace.',
    'Reconnectez-vous pour ouvrir votre espace de travail.',
  ],
  [
    'Offline. Temporary editing access ends at the displayed expiry.',
    'Hors ligne. L’accès temporaire à l’éditeur prend fin à la date indiquée.',
  ],
  [
    'Could not check your subscription. Paid features are paused.',
    'Vérification impossible. Les fonctions payantes sont suspendues.',
  ],
  [
    'Could not save this project. Resolve the save error before changing accounts.',
    'Enregistrement impossible. Corrigez l’erreur avant de changer de compte.',
  ],
  ['Plan information is unavailable. Try again.', 'Offre indisponible. Réessayez.'],
  [
    'Could not reach Studio. Check your connection and try again.',
    'Studio est inaccessible. Vérifiez votre connexion et réessayez.',
  ],
  [
    'Could not sync. Check your account and connection.',
    'Synchronisation impossible. Vérifiez votre compte et votre connexion.',
  ],
  [
    'Use a trusted HTTPS address without a path, credentials or query.',
    'Utilisez une adresse HTTPS de confiance sans chemin, identifiants ni paramètres.',
  ],
  [
    'Another device is editing this project. Try again to keep both versions.',
    'Un autre appareil modifie ce projet. Réessayez pour conserver les deux versions.',
  ],
  [
    'Sync pending. Your local projects are safe. Retry when connected.',
    'Synchronisation en attente. Vos projets locaux sont conservés. Réessayez une fois connecté.',
  ],
  ['Could not save the server setting.', 'Impossible d’enregistrer le serveur.'],
  ['Could not complete the request. Try again.', 'Échec de la demande. Réessayez.'],
])
const free: Status = { tier: 'free', configured: false }
type Action = '' | 'activate' | 'deactivate' | 'request' | 'verify' | 'logout'
type Save = () => Promise<void>
// Keep sign-in and purchases readable before a profile loads and after logout.
// This device preference contains no account data and never edits a design.
const languageKey = 'social-studio.account-language'
export function useAccess() {
  const [language, setLanguage] = useState(() => {
    try {
      const value = localStorage.getItem(languageKey)
      if (value === 'fr' || value === 'en') return value
    } catch {}
    return 'auto'
  })
  function changeLanguage(value: string) {
    if (!['auto', 'en', 'fr'].includes(value)) return
    setLanguage(value)
    try {
      if (value === 'auto') localStorage.removeItem(languageKey)
      else localStorage.setItem(languageKey, value)
    } catch {}
  }
  const [loaded, setLoaded] = useState(false)
  const [status, set] = useState<Status>(free)
  const [trial, setTrial] = useState<Plan>('Ultimate')
  const [pending, wait] = useState(false)
  const [reason, explain] = useState('')
  const clearError = () => set((prev) => ({ ...prev, error: undefined }))
  const running = useRef(false)
  async function check(action: Action = '', fields: Record<string, string> = {}, save?: Save) {
    if (running.current || (status.googleOnly && action && action !== 'logout')) return false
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
        closeOtherReviews()
        if (data.error) window.alert(data.error)
        if (action === 'verify' && !location.hash) history.replaceState(null, '', '#home')
        if (action === 'logout' && status.googleOnly) history.replaceState(null, '', location.pathname)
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
      setLoaded(true)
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
    window.addEventListener('studio:accesschange', visible)
    window.addEventListener('online', visible)
    window.addEventListener('focus', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('studio:accesschange', visible)
      window.removeEventListener('online', visible)
      window.removeEventListener('focus', visible)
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
  const preview = features.plans && !status.googleOnly && status.preview && !status.configured && !status.signedIn ? setTrial : undefined
  const current: Plan = preview
    ? trial
    : status.expiresAt && !(Date.parse(status.expiresAt) > Date.now())
      ? 'Free'
      : planName(status.tier)
  const label = preview ? current + ' preview' : current
  return {
    current,
    preview,
    status,
    loaded,
    check,
    pending,
    label,
    reason,
    explain,
    language,
    changeLanguage,
    clearError,
  }
}
type Access = ReturnType<typeof useAccess>
export function PlanButton({ access, open }: { access: Access; open: () => void }) {
  const { fr } = usePolicy()
  const title = access.status.googleOnly ? (fr ? 'Compte' : 'Account') : (fr ? 'Offre Studio' : 'Studio plan')
  const label =
    access.status.accountEnabled && !access.status.signedIn
      ? fr
        ? 'Se connecter'
        : 'Sign in'
      : access.status.googleOnly ? title : access.label
  return (
    <button
      className="plan-button"
      title={title}
      aria-label={title === label ? title : title + ' · ' + label}
      onClick={open}
    >
      <BadgeCheck />
      <span>{label}</span>
    </button>
  )
}
export function PlanDialog({ access, close, save }: { access: Access; close: () => void; save: Save }) {
  const { status: s, label, check, pending, reason } = access
  const plans = features.plans && !s.googleOnly
  const [admin, manage] = useState(false)
  const [key, write] = useState('')
  const [offer, choose] = useState('')
  const { fr, owned, packIssues } = usePolicy()
  const paused = Object.keys(packIssues).sort()
  const display = (text: string) => (fr ? (messagesFR.get(text) ?? text) : text)
  const date = (value: string) => new Date(value).toLocaleDateString(fr ? 'fr-FR' : 'en-GB')
  const eligible = (s.redeem ?? [])
    .filter((k) => !owned[k] && !packIssues[k] && (!s.activated || k.startsWith('pack.')))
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
      lang={fr ? 'fr' : 'en'}
      aria-label={!plans ? (fr ? 'Compte' : 'Account') : fr ? 'Offre Studio' : 'Studio plan'}
      onCancel={(e) => {
        e.preventDefault()
        if (!pending && !busy) close()
      }}
    >
      <div className="section">
        <h2>
          {!plans ? (fr ? 'Compte' : 'Account') : s.accountEnabled
            ? fr
              ? 'Compte et offre'
              : 'Account and plan'
            : fr
              ? 'Offre Studio'
              : 'Studio plan'}
        </h2>
        <select
          className="account-language"
          aria-label={!plans ? (fr ? 'Langue du compte' : 'Account language') : fr ? 'Langue du compte et des offres' : 'Account and plan language'}
          value={access.language}
          onChange={(e) => access.changeLanguage(e.target.value)}
        >
          <option value="auto">{fr ? 'Selon la création' : 'Match design'}</option>
          <option value="en" lang="en">
            English
          </option>
          <option value="fr" lang="fr">
            Français
          </option>
        </select>
        <button
          disabled={pending || busy}
          title={!plans ? (fr ? 'Fermer' : 'Close account') : fr ? 'Fermer les offres' : 'Close plan'}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {plans && <><div className="plan-current">
        <BadgeCheck />
        <strong>{fr && access.preview ? 'Aperçu · ' + access.current : label}</strong>
        {s.configured && s.sandbox && <b>{fr ? 'Mode test' : 'Sandbox'}</b>}
        {s.expiresAt && (
          <span>
            {fr ? 'Jusqu’au' : 'Until'} {date(s.expiresAt)}
          </span>
        )}
      </div>
      {s.planOwner && (
        <button className="lineBtn" onClick={() => manage(true)}>
          {fr ? 'Gérer les offres' : 'Manage plan settings'}
        </button>
      )}
      {admin && s.planOwner && <PlanAdmin close={() => manage(false)} refresh={() => check()} />}
      {reason && <div>{reason}</div>}
      {access.preview && (
        <>
          <small>
            {fr
              ? 'Essayez une offre sans paiement pendant cette session. Vos créations restent modifiables.'
              : 'Try a plan for this session. No payment is taken. Existing designs stay editable.'}
          </small>
          <PlanList compact current={access.current} preview={access.preview} />
        </>
      )}
      </>}
      {features.teams && !s.googleOnly && s.editableServer && !s.signedIn && (
        <section
          className="studio-account server-settings"
          aria-label={fr ? 'Serveur de comptes' : 'Account server'}
        >
          <div className="account-identity">
            <strong>
              <Server size={15} /> {fr ? 'Serveur de comptes' : 'Account server'}
            </strong>
            {s.server && (
              <button className="lineBtn" disabled={busy || pending} onClick={() => void connect('')}>
                {fr ? 'Déconnecter' : 'Disconnect'}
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
                {fr
                  ? 'Choisissez un serveur de confiance pour vérifier votre adresse e-mail et votre abonnement Social Studio.'
                  : 'Use a trusted Social Studio account server. It verifies your email and checks your plan.'}
              </small>
              <label className="field">
                {fr ? 'Adresse du serveur' : 'Server address'}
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
                {busy
                  ? fr
                    ? 'Enregistrement…'
                    : 'Saving…'
                  : fr
                    ? 'Utiliser ce serveur'
                    : 'Use this server'}
              </button>
            </form>
          )}
        </section>
      )}
      {message && <small role="status">{display(message)}</small>}
      {features.teams && s.accountEnabled && (
        <section className="studio-account" aria-label={fr ? 'Compte Studio' : 'Studio account'}>
          {s.signedIn ? (
            <>
              <div className="account-identity">
                <strong>{s.email}</strong>
                <button
                  className="lineBtn"
                  disabled={pending || busy}
                  onClick={() => void check('logout', {}, save)}
                >
                  {fr ? 'Déconnecter cet appareil' : 'Sign out on this device'}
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
              {s.projectSync && s.workspace?.actions.includes("projects.sync") && (
                <div className="server-settings">
                  <div className="account-identity">
                    <strong>
                      <Cloud size={16} /> {fr ? 'Synchronisation des projets' : 'Project sync'}
                    </strong>
                    <button
                      className="lineBtn"
                      disabled={busy || pending}
                      onClick={() => void connect()}
                    >
                      <RefreshCw size={15} />
                      {busy ? (fr ? 'Synchronisation…' : 'Syncing…') : fr ? 'Synchroniser' : 'Sync now'}
                    </button>
                  </div>
                  {s.server && <small>{s.server}</small>}
                  <small>
                    {projectSyncState() === 'pending'
                      ? fr
                        ? 'Les modifications seront synchronisées à la reconnexion. '
                        : 'Changes are waiting for a connection. '
                      : projectSyncState() === 'conflict'
                        ? fr
                          ? 'Deux versions sont en attente. '
                          : 'Two versions are waiting. '
                        : ''}
                    {fr
                      ? 'La synchronisation ouvre vos projets et conserve les deux versions en cas de modification sur un autre appareil.'
                      : 'Sync now opens Projects and keeps both versions if another device edited the same design.'}
                  </small>
                </div>
              )}
            </>
          ) : s.googleOnly ? (
            <div className="ss" style={{ display: 'contents' }}>
              <GoogleAccount status={s} fr={fr} save={save} welcome />
            </div>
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
                  <small role="status">
                    {fr
                      ? 'Un code valable 10 minutes a été envoyé à ' + email.trim() + '.'
                      : 'Check ' + email.trim() + ' for a code. It expires in 10 minutes.'}
                  </small>
                  <label className="field">
                    {fr ? 'Code à 8 chiffres' : '8-digit code'}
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
                      {pending ? (fr ? 'Connexion…' : 'Signing in…') : fr ? 'Se connecter' : 'Sign in'}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      className="lineBtn"
                      onClick={() => {
                        access.clearError()
                        setSent(false)
                        setCode('')
                      }}
                    >
                      {fr ? 'Changer d’adresse ou renvoyer le code' : 'Change email or resend'}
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
                    {fr ? 'Adresse e-mail du compte' : 'Account email'}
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
                    {pending
                      ? fr
                        ? 'Envoi…'
                        : 'Sending…'
                      : fr
                        ? 'Envoyer le code de connexion'
                        : 'Send sign-in code'}
                  </button>
                </>
              )}
            </form>
          )}
          <small>
            {s.googleOnly
              ? fr ? 'Espace de test temporaire.' : 'This test workspace is temporary.'
              : s.projectSync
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
      {s.error && <p role="alert">{display(s.error)}</p>}
      {plans && <>
      {features.packs && Object.entries(owned).map(([name, end]) => (
        <div className="plan-current" key={name}>
          <BadgeCheck />
          <strong>{name.slice(5)}</strong>
          <span>
            {fr ? 'Pack annuel jusqu’au' : 'Annual pack until'} {date(end)}
          </span>
        </div>
      ))}
      {features.packs && paused.length > 0 && (
        <section className="pack-recovery-list" aria-label={fr ? 'Accès aux packs' : 'Pack access'}>
          <div role="status">
            {paused.map((name) => (
              <PackRecovery key={name} name={name} />
            ))}
          </div>
          <small>
            {fr
              ? 'Actualisez vos achats avec votre adresse de facturation. Si le problème persiste, contactez le support avec votre reçu avant tout nouvel achat.'
              : 'Refresh purchases while signed in with your billing email. If access is still missing, contact support with your receipt before buying again.'}
          </small>
          <button
            type="button"
            className="lineBtn"
            disabled={pending || busy}
            onClick={() => void check()}
          >
            {fr ? 'Actualiser mes achats' : 'Refresh purchases'}
          </button>
        </section>
      )}
      {!access.preview && <PlanList compact current={access.current} />}
      <small>
        {fr
          ? 'La publication automatique nécessite une connexion compatible, une approbation et un serveur actif. Vous pouvez toujours exporter une copie modifiable.'
          : 'Automatic posting requires a supported connection, approval and a running host. You can always export an editable backup.'}
      </small>
      {s.configured && direct && (!s.accountEnabled || s.signedIn) && (
        <>
          {!s.activated && !s.sandbox && s.checkout && validCheckout(s.checkout) && (
            <button
              className="lineBtn"
              onClick={() =>
                void openCheckout(s.checkout!).catch(() =>
                  fail(fr ? 'Impossible d’ouvrir le navigateur.' : 'Could not open your browser.'),
                )
              }
            >
              {fr
                ? 'Voir le tarif sur Freemius'
                : 'Review ' +
                  (s.checkoutTier ? planName(s.checkoutTier) : 'subscription') +
                  ' pricing on Freemius'}{' '}
              ↗
            </button>
          )}
          {checkoutError && <p role="alert">{checkoutError}</p>}
          {s.activated &&
            !s.needsKey &&
            (s.accountEnabled && unlink ? (
              <div className="account-unlink">
                <strong>
                  {fr
                    ? 'Dissocier cette licence sur tous les appareils ?'
                    : 'Unlink this licence from all devices?'}
                </strong>
                <small>
                  {fr
                    ? 'Ce compte perdra l’accès à cette offre. La facturation continuera. Les packs achetés séparément resteront associés.'
                    : 'Plan access will end on this account. Billing continues. Separate packs stay linked.'}
                </small>
                <div className="account-actions">
                  <button className="lineBtn" disabled={pending} onClick={() => confirmUnlink(false)}>
                    {fr ? 'Conserver la licence' : 'Keep licence'}
                  </button>
                  <button
                    className="lineBtn"
                    disabled={pending}
                    onClick={async () => {
                      if (await check('deactivate')) confirmUnlink(false)
                    }}
                  >
                    {fr ? 'Confirmer la dissociation' : 'Confirm unlink'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="lineBtn"
                disabled={pending}
                onClick={() => (s.accountEnabled ? confirmUnlink(true) : void check('deactivate'))}
              >
                {s.accountEnabled
                  ? fr
                    ? 'Dissocier la licence sur tous les appareils'
                    : 'Unlink licence on all devices'
                  : fr
                    ? 'Désactiver cette installation'
                    : 'Deactivate this installation'}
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
                  ? fr
                    ? 'Saisissez à nouveau votre clé de licence'
                    : 'Re-enter the original licence key'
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
                  : fr
                    ? 'L’activation transmet votre clé et l’identifiant de cette installation à Freemius. Conservez la clé après le redémarrage.'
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
                  ? fr
                    ? 'Vérification…'
                    : 'Checking…'
                  : s.accountEnabled
                    ? fr
                      ? 'Associer la licence au compte'
                      : 'Link licence to account'
                    : fr
                      ? 'Activer la licence'
                      : 'Activate licence'}
              </button>
            </form>
          )}
        </>
      )}
      {!s.preview && paused.length === 0 && (
        <button className="lineBtn" disabled={pending} onClick={() => void check()}>
          {fr ? 'Actualiser l’offre' : 'Refresh plan'}
        </button>
      )}
      </>}
    </dialog>
  )
}
