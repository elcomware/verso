import { features } from '../release'
import { DriveBackups } from '../drive/DriveBackups'
import { useEffect, useRef, useState } from 'react'
import google from '../../pro/marks/google.svg?inline'
import drive from '../../pro/marks/drive.svg?inline'
import { ExternalLink } from 'lucide-react'
import type { Status } from '../plans/Billing'
import { googleAuthAddress, openGoogle, studioFetch } from '../../platform'
import { closeOtherReviews } from '../../pro/reviewPreviews'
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
function changeProfile(guest: boolean) {
  closeOtherReviews()
  const query = new URLSearchParams(location.search)
  query.delete('start')
  history.replaceState(null, '', location.pathname + (query.size ? '?' + query : '') + (guest ? '' : '#home'))
  location.reload()
}

function GoogleControls({ status, fr, save, welcome, workspace, onFlow }: Props) {
  const local = status.localGoogle === true
  const googleOnly = local || status.googleOnly === true
  const signed = local ? !!status.localProfile : !!status.signedIn
  const t = (en: string, f: string) => (fr ? f : en)
  const [info, set] = useState<Connection>()
  const [challenge, prompt] = useState<{ mode: Mode; url: string }>()
  const [code, enter] = useState('')
  const [error, warn] = useState('')
  const [busy, block] = useState(false)
  const [opened, show] = useState(false)
  const [leaving, confirm] = useState(false)
  const working = useRef(false)
  const owner = local ? signed : status.workspace?.role === 'owner'
  const mounted = useRef(true)
  const pending = useRef(false)
  useEffect(() => {
    onFlow?.(!!challenge || (googleOnly && busy))
  }, [challenge, onFlow, googleOnly, busy])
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
  const disabled = local
    ? t('Google sign-in is unavailable in this installation.', 'La connexion Google est indisponible sur cet appareil.')
    : t('Google sign-in is unavailable on this server.', 'La connexion Google est indisponible sur ce serveur.')
  const failed = t('Check your connection and try again.', 'Vérifiez la connexion et réessayez.')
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
            if (!v.drive) show(false)
          }
        })
        .catch(() => {
          if (live && (!welcome || googleOnly)) warn(failed)
        })
    update()
    window.addEventListener('focus', update)
    window.addEventListener('studio:driveexpired', update)
    return () => {
      live = false
      window.removeEventListener('focus', update)
      window.removeEventListener('studio:driveexpired', update)
    }
  }, [status.accountId, status.localProfile?.id, local, googleOnly])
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
          changeProfile(false)
          return
        }
        if (!live || !pending.current) return
        pending.current = false
        prompt(undefined)
        if (!res.ok) {
          warn(res.status === 403 && mode === 'drive'
            ? t('Choose the same Google account and allow access to Studio files.', 'Choisissez le même compte Google et autorisez l’accès aux fichiers Studio.')
            : t('Google sign-in was cancelled or expired. Try again.', 'Connexion Google annulée ou expirée. Réessayez.'))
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
        warn(failed)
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
          warn(t('Save your current project before switching profiles.', 'Enregistrez le projet avant de changer de profil.'))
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
        warn(res.status === 503 ? disabled : failed)
        return
      }
      if (!res.ok) {
        if (res.status === 423)
          warn(
            t(
              'All device slots are in use. Sign out on another device first.',
              'Déconnectez un autre appareil pour libérer une place.',
            ),
          )
        else if (res.status === 403 && mode === 'drive') {
          // Drive consent is a new browser step. Restart it so the user can
          // select the linked Google identity and receive a fresh code.
          prompt(undefined)
          enter('')
          warn(t(
            'Connect Drive again. Choose the Google account linked to this Studio profile and allow file access.',
            'Reconnectez Drive. Choisissez le compte Google associé à ce profil Studio et autorisez l’accès aux fichiers.',
          ))
        } else if (res.status === 409 && mode === 'link') {
          prompt(undefined)
          enter('')
          warn(t(
            'Choose the Google account with the same verified email as your Studio profile.',
            'Choisissez le compte Google dont l’adresse vérifiée correspond à celle de votre profil Studio.',
          ))
        } else if (res.status === 409 && googleOnly) {
          prompt(undefined)
          enter('')
          warn(t('Restart sign-in and choose your original Google account.', 'Reconnectez-vous avec votre compte Google d’origine.'))
        } else if (res.status === 409)
          warn(
            t(
              'Sign in with your Studio email first. Link the matching Google account in Settings.',
              'Connectez-vous par e-mail, puis associez le compte Google correspondant dans les paramètres.',
            ),
          )
        else if (res.status === 401 || res.status === 400 || res.status === 403)
          warn(
            t(
              'Check the code and account, or restart Google sign-in.',
              'Vérifiez le code et le compte, ou recommencez la connexion.',
            ),
          )
        else warn(failed)
        return
      }
      const body = await res.json()
      if (action === 'logout') {
        // The hosted bridge returns an unsigned guest report without the
        // Google-only flag. The next bootstrap reads the server mode again.
        if (body.signedIn !== false || body.localProfile ||
            (local ? !body.localGoogle || body.accountEnabled : !body.accountEnabled || !status.googleOnly)) throw Error()
        if (body.error) window.alert(body.error)
        changeProfile(true)
        return
      }
      if (action === 'start' && mode) {
        pending.current = local
        const url = local && body.native === true && body.url === '' ? '' : googleAuthAddress(body.url)
        prompt({ mode, url })
        enter('')
        if (local && url) await openGoogle(url).catch(() => warn(failed))
        return
      }
      if (action === 'finish' && mode === 'login') {
        if (!body.signedIn) throw Error()
        changeProfile(false)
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
      warn(failed)
    } finally {
      working.current = false
      block(false)
    }
  }
  if (!info?.enabled && welcome && !googleOnly) return null
  const action: Mode = !signed ? 'login' : local || info?.linked ? 'drive' : 'link'
  const canUse = signed && owner && !!info?.drive
  return (
    <div className={'google-control' + (welcome ? ' google-welcome' : '')}>
      {!welcome && <h3>{googleOnly ? t('Google profile', 'Profil Google') : signed ? 'Google Drive' : 'Google'}</h3>}
      {googleOnly && signed && (
        <div className="google-actions" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ minWidth: 0 }}>{local ? status.localProfile?.email : t('Temporary test workspace', 'Espace de test temporaire')}</strong>
          <button type="button" className="sb" disabled={busy || !!challenge} onClick={() => void call('logout')}>
            {t('Sign out', 'Se déconnecter')}
          </button>
        </div>
      )}
      {!info?.enabled ? (
        !error && info && <p>{disabled}</p>
      ) : challenge && local ? (
        <div className="google-code">
          <p role="status">
            {challenge.url
              ? t('Continue in your browser, then return here. Studio will finish automatically.', 'Confirmez dans votre navigateur et revenez ici. Studio terminera automatiquement.')
              : t('Select your account in the Google window. You will return here automatically.', 'Choisissez votre compte dans la fenêtre Google. Le retour sera automatique.')}
          </p>
          <div className="google-actions">
            {challenge.url && (
              <button
                className="sb"
                type="button"
                disabled={busy}
                onClick={() => void openGoogle(challenge.url).catch(() => warn(failed))}
              >
                <ExternalLink size={16} />{t('Open Google', 'Ouvrir Google')}
              </button>
            )}
            <button type="button" className="sb" disabled={busy} onClick={() => void call('cancel')}>
              {t('Cancel', 'Annuler')}
            </button>
          </div>
        </div>
      ) : challenge ? (
        <div className="google-code">
          <p>
            {t(
              'Keep Studio open. Confirm in your browser, then return with the eight-digit code.',
              'Gardez Studio ouvert. Confirmez dans votre navigateur, puis revenez avec le code à huit chiffres.',
            )}
          </p>
          <button
            className="sb"
            type="button"
            disabled={busy}
            onClick={() => void openGoogle(challenge.url).catch(() => warn(failed))}
          >
            <ExternalLink size={16} />
            {t('Open Google', 'Ouvrir Google')}
          </button>
          <label>
            {t('Google confirmation code', 'Code de confirmation Google')}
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
                ? t('Finish sign-in', 'Terminer la connexion')
                : t('Confirm', 'Confirmer')}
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
              {t('Cancel', 'Annuler')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {signed && features.drive && (
            <p>
              {!owner
                ? t(
                    'Only the owner can save this workspace to their Drive.',
                    'Seul le propriétaire peut enregistrer cet espace dans son Drive.',
                  )
                : !local && !info.linked
                  ? t(
                      'Link the same verified Google address. Drive access is a separate choice.',
                      'Associez la même adresse Google vérifiée. L’accès à Drive est facultatif.',
                    )
                  : canUse
                    ? t(
                        'Connected on this device. Each workspace has its own folder in your Drive. Files use your storage and follow that folder’s sharing settings.',
                        'Connexion active sur cet appareil. Chaque espace a son dossier Drive. Vos copies utilisent votre stockage et suivent les règles de partage du dossier.',
                      )
                    : t(
                        'Allow Studio to manage its own files in your Drive. Your storage is used only when you choose to save a copy.',
                        'Autorisez Studio à gérer ses fichiers dans votre Drive. Seuls les fichiers choisis y seront enregistrés.',
                      )}
            </p>
          )}
          <div className="google-actions">
            {canUse && (
              <button
                type="button"
                className="sb"
                title={t('Open Google Drive', 'Ouvrir Google Drive')}
                onClick={() => show(true)}
              >
                <img src={drive} width={20} height={20} alt="" />
                {t('Open Google Drive', 'Ouvrir Google Drive')}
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
                  ? t('Confirm disconnect', 'Confirmer la déconnexion')
                  : t('Disconnect Drive', 'Déconnecter Drive')}
              </button>
            ) : (
              (action !== 'drive' || (owner && features.drive)) && (
                <button
                  type="button"
                  className={action === 'login' ? 'sb google-sign-in' : 'sb'}
                  title={action === 'drive' ? t('Connect Google Drive', 'Connecter Google Drive') : undefined}
                  disabled={busy}
                  onClick={() => void call('start', action)}
                >
                  {action !== 'link' && (
                    <img src={action === 'login' ? google : drive} width={20} height={20} alt="" />
                  )}
                  {action === 'login'
                    ? t('Sign in with Google', 'Se connecter avec Google')
                    : action === 'link'
                      ? t('Link Google account', 'Associer le compte Google')
                      : t('Connect Google Drive', 'Connecter Google Drive')}
                </button>
              )
            )}
            {leaving && (
              <button type="button" className="sb" onClick={() => confirm(false)}>
                {t('Cancel', 'Annuler')}
              </button>
            )}
          </div>
          {leaving && (
            <p>
              {t(
                'Disconnecting stops all Drive transfers on this device. Existing copies stay in Drive.',
                'Les transferts s’arrêtent sur cet appareil. Vos copies restent dans Drive.',
              )}
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {features.drive && signed && owner && <DriveBackups fr={fr} connected={canUse} save={save} />}
      {opened && canUse && (
        <DriveFiles
          fr={fr}
          workspace={workspace || t('Personal', 'Personnel')}
          save={save}
          canWrite
          close={() => show(false)}
        />
      )}
    </div>
  )
}
