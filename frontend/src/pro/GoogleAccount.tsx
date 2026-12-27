import { DriveBackups } from './DriveBackups'
import { useEffect, useRef, useState } from 'react'
import google from './marks/google.svg?inline'
import drive from './marks/drive.svg?inline'
import { ExternalLink } from 'lucide-react'
import type { Status } from '../Billing'
import { googleAuthAddress, openGoogle, studioFetch } from '../platform'
import { closeOtherReviews } from './reviewPreviews'
import { DriveFiles } from './DriveFiles'
import './googleAccount.css'

type Connection = { enabled: boolean; linked: boolean; drive: boolean }
type Mode = 'login' | 'link' | 'drive'
type Props = {
  status: Status
  fr: boolean
  save: () => Promise<void>
  welcome?: boolean
  onFlow?: (active: boolean) => void
  workspace?: string
}

export function GoogleAccount({ status, fr, save, welcome, workspace, onFlow }: Props) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [info, set] = useState<Connection>()
  const [challenge, prompt] = useState<{ mode: Mode; url: string }>()
  useEffect(() => {
    onFlow?.(!!challenge)
  }, [challenge, onFlow])
  const [code, enter] = useState('')
  const [error, warn] = useState('')
  const [busy, block] = useState(false)
  const [opened, show] = useState(false)
  const [leaving, confirm] = useState(false)
  const working = useRef(false)
  const base = '/api/account/google/'
  const owner = status.workspace?.role === 'owner'
  const disabled = t(
    'Google sign-in is unavailable on this server.',
    'La connexion Google est indisponible sur ce serveur.',
  )
  const failed = t('Check your connection and try again.', 'Vérifiez la connexion et réessayez.')
  async function connection() {
    const r = await studioFetch(base + 'status', { cache: 'no-store' })
    if (!r.ok) throw Error()
    return (await r.json()) as Connection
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
          if (live && !welcome) warn(failed)
        })
    update()
    window.addEventListener('focus', update)
    window.addEventListener('studio:driveexpired', update)
    return () => {
      live = false
      window.removeEventListener('focus', update)
      window.removeEventListener('studio:driveexpired', update)
    }
  }, [status.accountId])
  async function call(action: 'start' | 'finish' | 'disconnect', mode?: Mode) {
    if (working.current) return
    working.current = true
    block(true)
    warn('')
    try {
      if (action === 'finish' && mode === 'login') await save()
      const res = await studioFetch(base + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'start' ? { mode } : action === 'finish' ? { code } : {}),
      })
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
      if (action === 'start' && mode) {
        prompt({ mode, url: googleAuthAddress(body.url) })
        enter('')
        return
      }
      if (action === 'finish' && mode === 'login') {
        if (!body.signedIn) throw Error()
        closeOtherReviews()
        history.replaceState(null, '', '#home')
        location.reload()
        return
      }
      prompt(undefined)
      enter('')
      confirm(false)
      set(await connection())
      window.dispatchEvent(new Event('studio:drivechange'))
    } catch {
      warn(failed)
    } finally {
      working.current = false
      block(false)
    }
  }
  if (!info?.enabled && welcome) return null
  const action: Mode = !status.signedIn ? 'login' : !info?.linked ? 'link' : 'drive'
  const canUse = !!status.signedIn && owner && !!info?.drive
  return (
    <div className={'google-control' + (welcome ? ' google-welcome' : '')}>
      {!welcome && <h3>{status.signedIn ? 'Google Drive' : 'Google'}</h3>}
      {!info?.enabled ? (
        !error && info && <p>{disabled}</p>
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
          {status.signedIn && (
            <p>
              {!owner
                ? t(
                    'Only the owner can save this workspace to their Drive.',
                    'Seul le propriétaire peut enregistrer cet espace dans son Drive.',
                  )
                : !info.linked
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
            {info.drive && status.signedIn ? (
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
              (action !== 'drive' || owner) && (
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
      {status.signedIn && owner && <DriveBackups fr={fr} connected={canUse} save={save} />}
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
