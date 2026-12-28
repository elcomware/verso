import { accountText, type AccountMessage } from '../accounts/accountMessages'
import { features } from '../../app/release'
import { DriveBackups } from '../drive/DriveBackups'
import { useEffect, useRef, useState } from 'react'
import google from '../../ui/marks/google.svg?inline'
import drive from '../../ui/marks/drive.svg?inline'
import { ExternalLink } from 'lucide-react'
import type { Status } from '../plans/Billing'
import { googleAuthAddress, openGoogle, studioFetch } from '../../adapters/platform'
import { closeOtherReviews } from '../review/reviewPreviews'
import { DriveFiles } from '../drive/DriveFiles'
import './googleAccount.css'

type Connection = { enabled: boolean; linked: boolean; drive: boolean; local?: boolean }
type Mode = 'login' | 'link' | 'drive'
type Props = {
  status: Status
  fr: boolean
  save: () => Promise<void>
  welcome?: boolean
  onFlow?: (active: boolean) => void
  workspace?: string
}

export function GoogleAccount(props: Props) {
  return features.google ? <GoogleControls {...props} /> : null
}

const base = '/api/account/google/'
function post(path: string, body: object = {}) {
  return studioFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
function changeProfile(destination: '' | '#home' | '#settings') {
  closeOtherReviews()
  const query = new URLSearchParams(location.search)
  query.delete('start')
  history.replaceState(null, '', location.pathname + (query.size ? '?' + query : '') + destination)
  location.reload()
}

function GoogleControls({ status, fr, save, welcome, workspace, onFlow }: Props) {
  const local = status.localGoogle === true
  const googleOnly = local || status.googleOnly === true
  const signed = local ? !!status.localProfile : !!status.signedIn
  const t = accountText(fr)
  const [info, set] = useState<Connection>()
  const [challenge, prompt] = useState<{ mode: Mode; url: string }>()
  const [code, enter] = useState('')
  const [error, warn] = useState<AccountMessage | ''>('')
  const [busy, block] = useState(false)
  const [opened, show] = useState(false)
  const [leaving, confirm] = useState(false)
  const working = useRef(false)
  const owner = local ? signed : status.workspace?.role === 'owner'
  const mounted = useRef(true)
  const pending = useRef(false)
  useEffect(() => {
    onFlow?.(!!challenge || busy)
  }, [challenge, onFlow, busy])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (pending.current) {
        pending.current = false
        void post(base + 'cancel').catch(() => {})
      }
    }
  }, [])
  const disabled = local ? 'disabledLocal' : 'disabledHosted'
  async function connection() {
    const r = await studioFetch(base + 'status', { cache: 'no-store' })
    if (!r.ok) throw Error()
    const result = (await r.json()) as Connection
    if ((result.local === true) !== local) throw Error()
    return { ...result, drive: features.drive && result.drive }
  }
  useEffect(() => {
    let live = true
    const update = () =>
      void connection()
        .then((v) => {
          if (live) {
            set(v)
            warn((prior) => prior === 'connectionFailed' ? '' : prior)
            if (!v.drive) show(false)
          }
        })
        .catch(() => {
          if (live) warn('connectionFailed')
        })
    update()
    window.addEventListener('focus', update)
    window.addEventListener('studio:driveexpired', update)
    return () => {
      live = false
      window.removeEventListener('focus', update)
      window.removeEventListener('studio:driveexpired', update)
    }
  }, [status.accountId, status.localProfile?.id, local])
  // A desktop browser returns to a one-use native loopback listener. On
  // mobile the operating system delivers the result to native code. Neither
  // path needs a code, a bearer token or an identity from this webview.
  useEffect(() => {
    if (!local || !challenge) return
    const mode = challenge.mode
    let live = true
    let timer: number
    async function poll() {
      if (!live || !pending.current) return
      try {
        const res = await post(base + 'finish')
        if (res.status === 202) {
          if (live && pending.current) timer = window.setTimeout(poll, 1000)
          return
        }
        // The bridge may have changed profiles just before a cancellation.
        // A fresh document must adopt the new generation in this case too.
        if (res.ok && mode === 'login') {
          const result: Status = await res.json()
          if (!result.localGoogle || !result.localProfile?.id || result.signedIn || result.accountEnabled) throw Error()
          pending.current = false
          changeProfile('#home')
          return
        }
        if (!live || !pending.current) return
        pending.current = false
        prompt(undefined)
        if (!res.ok) {
          warn(res.status === 403 && mode === 'drive'
            ? 'driveConsent'
            : 'expired')
          return
        }
        warn('')
        set(await connection())
        window.dispatchEvent(new Event('studio:drivechange'))
      } catch {
        if (!live) return
        if (pending.current) void post(base + 'cancel').catch(() => {})
        pending.current = false
        prompt(undefined)
        warn('connectionFailed')
      }
    }
    timer = window.setTimeout(poll, 650)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [local, challenge])

  async function call(action: 'start' | 'finish' | 'disconnect' | 'cancel' | 'logout', mode?: Mode) {
    if (working.current) return
    working.current = true
    block(true)
    warn('')
    try {
      if (action === 'logout' || (mode === 'login' && action === (local ? 'start' : 'finish'))) {
        try {
          await save()
        } catch {
          warn('saveFailed')
          return
        }
      }
      if (!mounted.current) return
      if (action === 'cancel') {
        pending.current = false
        prompt(undefined)
      }
      const res = await post(action === 'logout' ? '/api/account/logout' : base + action,
        action === 'start' ? { mode } : action === 'finish' ? { code } : {})
      if (!mounted.current && local && action === 'start' && res.ok) {
        await post(base + 'cancel')
        return
      }
      if (local && !res.ok) {
        warn(res.status === 503 ? disabled : 'connectionFailed')
        return
      }
      if (!res.ok) {
        // A slot refusal or identity mismatch consumes this browser confirmation.
        // Retrying must start a fresh consent step, keeping the guest profile intact.
        if (action === 'finish') enter('')
        if (res.status === 423 || res.status === 409 || (res.status === 403 && mode === 'drive')) {
          prompt(undefined)
          if (res.status === 423) warn('noSlots')
          else if (res.status === 403) warn('reconnectDrive')
          else if (mode === 'link') warn('wrongLink')
          else warn(googleOnly ? 'originalAccount' : 'needsSupport')
        } else if (res.status === 401 || res.status === 400 || res.status === 403) {
          warn('rejected')
        } else warn(res.status === 503 ? disabled : 'connectionFailed')
        return
      }
      const body = await res.json()
      if (action === 'logout') {
        // The hosted bridge returns an unsigned guest report without the
        // Google-only flag. The next bootstrap reads the server mode again.
        if (body.signedIn !== false || body.localProfile ||
            (local ? !body.localGoogle || body.accountEnabled : !body.accountEnabled || !status.googleOnly)) throw Error()
        if (body.error) window.alert(body.error)
        changeProfile('')
        return
      }
      if (action === 'start' && mode) {
        pending.current = local
        const url = local && body.native === true && body.url === '' ? '' : googleAuthAddress(body.url)
        prompt({ mode, url })
        enter('')
        if (local && url) await openGoogle(url).catch(() => warn('connectionFailed'))
        return
      }
      if (action === 'finish' && mode === 'login') {
        if (!body.signedIn) throw Error()
        changeProfile(!googleOnly && location.hash === '#settings' ? '#settings' : '#home')
        return
      }
      prompt(undefined)
      enter('')
      confirm(false)
      set(await connection())
      window.dispatchEvent(new Event('studio:drivechange'))
    } catch {
      if (pending.current && action === 'start') {
        pending.current = false
        void post(base + 'cancel').catch(() => {})
      }
      warn('connectionFailed')
    } finally {
      working.current = false
      block(false)
    }
  }
  const action: Mode = !signed ? 'login' : local || info?.linked ? 'drive' : 'link'
  const canUse = signed && owner && !!info?.drive
  return (
    <div className={'google-control' + (welcome ? ' google-welcome' : '')}>
      {!welcome && <h3>{googleOnly ? t('profile') : signed ? 'Google Drive' : 'Google'}</h3>}
      {googleOnly && signed && (
        <div className="google-actions" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ minWidth: 0 }}>{local ? status.localProfile?.email : t('temporary')}</strong>
          <button type="button" className="sb" disabled={busy || !!challenge} onClick={() => void call('logout')}>
            {t('signOut')}
          </button>
        </div>
      )}
      {!info?.enabled ? (
        !error && info && <p>{t(disabled)}</p>
      ) : challenge && local ? (
        <div className="google-code">
          <p role="status">
            {challenge.url
              ? t('browserStep')
              : t('nativeStep')}
          </p>
          <div className="google-actions">
            {challenge.url && (
              <button
                className="sb"
                type="button"
                disabled={busy}
                onClick={() => void openGoogle(challenge.url).catch(() => warn('connectionFailed'))}
              >
                <ExternalLink size={16} />{t('openGoogle')}
              </button>
            )}
            <button type="button" className="sb" disabled={busy} onClick={() => void call('cancel')}>
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : challenge ? (
        <div className="google-code">
          <p>
            {t('confirmationStep')}
          </p>
          <button
            className="sb"
            type="button"
            disabled={busy}
            onClick={() => void openGoogle(challenge.url).catch(() => warn('connectionFailed'))}
          >
            <ExternalLink size={16} />
            {t('openGoogle')}
          </button>
          <label>
            {t('confirmationCode')}
            <input
              value={code}
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={8}
              onChange={(e) => enter(e.target.value.replace(/\D/g, '').slice(0, 8))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (code.length === 8) void call('finish', challenge.mode)
                }
              }}
            />
          </label>
          <div className="google-actions">
            <button
              type="button"
              className="sb dark"
              disabled={busy || code.length !== 8}
              onClick={() => void call('finish', challenge.mode)}
            >
              {challenge.mode === 'login'
                ? t('finishLogin')
                : t('confirm')}
            </button>
            <button
              type="button"
              className="sb"
              disabled={busy}
              onClick={() => {
                prompt(undefined)
                enter('')
                warn('')
              }}
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {signed && features.drive && (
            <p>
              {!owner
                ? t('requireOwner')
                : !local && !info.linked
                  ? t('linkBeforeDrive')
                  : canUse
                    ? t('driveConnected')
                    : t('driveRequest')}
            </p>
          )}
          <div className="google-actions">
            {canUse && (
              <button
                type="button"
                className="sb"
                title={t('openDrive')}
                onClick={() => show(true)}
              >
                <img src={drive} width={20} height={20} alt="" />
                {t('openDrive')}
              </button>
            )}
            {info.drive && signed ? (
              <button
                type="button"
                className="sb"
                disabled={busy}
                onClick={() => (leaving ? void call('disconnect') : confirm(true))}
              >
                {leaving
                  ? t('confirmDisconnect')
                  : t('disconnectDrive')}
              </button>
            ) : (
              (action !== 'drive' || (owner && features.drive)) && (
                <button
                  type="button"
                  className={action === 'login' ? 'sb google-sign-in' : 'sb'}
                  title={action === 'drive' ? t('connectDrive') : undefined}
                  disabled={busy}
                  onClick={() => void call('start', action)}
                >
                  {action !== 'link' && (
                    <img src={action === 'login' ? google : drive} width={20} height={20} alt="" />
                  )}
                  {action === 'login'
                    ? t('signInGoogle')
                    : action === 'link'
                      ? t('linkGoogle')
                      : t('connectDrive')}
                </button>
              )
            )}
            {leaving && (
              <button type="button" className="sb" onClick={() => confirm(false)}>
                {t('cancel')}
              </button>
            )}
          </div>
          {leaving && (
            <p>
              {t('disconnectHelp')}
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{t(error)}</p>}
      {features.drive && signed && owner && <DriveBackups fr={fr} connected={canUse} save={save} />}
      {opened && canUse && (
        <DriveFiles
          fr={fr}
          workspace={workspace || t('personal')}
          save={save}
          canWrite
          close={() => show(false)}
        />
      )}
    </div>
  )
}
