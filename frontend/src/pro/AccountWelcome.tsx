import { features } from '../features/release'
import { GoogleAccount } from '../features/google/GoogleAccount'
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { type useAccess } from '../features/plans/Billing'
import { desktop, desktopWindow } from '../platform'
import WindowControls from '../WindowControls'
import { Mark } from './UI'
import '../features/teams/organisationSwitch.css'

const noDraft = async () => {}
export function AccountWelcome({
  access,
  guest,
}: {
  access: ReturnType<typeof useAccess>
  guest: () => void
}) {
  const local = access.status.localGoogle === true
  const googleOnly = local || access.status.googleOnly === true
  const [google, setGoogle] = useState(false)
  const [email, address] = useState('')
  const [code, enter] = useState('')
  const [sent, next] = useState(false)
  const [error, warn] = useState('')
  const fr = access.language === 'fr' || (access.language === 'auto' && navigator.language.startsWith('fr'))
  const t = (en: string, f: string) => (fr ? f : en)
  return (
    <div className="ss ss-welcome" lang={fr ? 'fr' : 'en'}>
      <header className="wel-top">
        <Mark />
        <span className="spacer ws-drag" />
        {desktop && (
          <WindowControls fr={fr} host={desktopWindow} save={noDraft} busy={access.pending} warn={warn} />
        )}
      </header>
      <main className="wel-card">
        <form
          className="wel-form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (googleOnly || access.pending || google) return
            if (sent) {
              const ok = await access.check('verify', { email: email.trim(), code }, noDraft)
              if (!ok) enter('')
            } else if (await access.check('request', { email: email.trim() })) next(true)
          }}
        >
          <h1>
            {google
              ? t('Sign in with Google', 'Se connecter avec Google')
              : googleOnly
                ? t('Welcome', 'Bienvenue')
                : sent
                  ? t('Check your email', 'Consultez vos e-mails')
                  : t('Sign in or create an account', 'Connexion ou création de compte')}
          </h1>
          {!google && (
            <p>
              {googleOnly && !local
                ? t(
                    'This test workspace is temporary. Sign in with Google or continue as a guest. Your guest projects stay separate.',
                    'Cet espace de test est temporaire. Connectez-vous avec Google ou continuez en tant qu’invité. Vos projets invités restent séparés.',
                  ) + (features.drive ? t(' Connecting Drive is optional.', ' La connexion à Drive est facultative.') : '')
                : local
                ? t(
                    'Sign in to open your own projects on this device. Guest projects stay separate.',
                    'Connectez-vous pour ouvrir vos projets sur cet appareil. Les projets invités restent séparés.',
                  ) + (features.drive ? t(' You can connect Google Drive later.', ' Vous pourrez connecter Google Drive plus tard.') : '')
                : sent
                  ? t('Enter the code sent to ', 'Saisissez le code envoyé à ') +
                    email.trim() +
                    t('. It expires in 10 minutes.', '. Il expire dans 10 minutes.')
                  : t(
                      'Use one verified email for your personal projects and the organisations you manage. New accounts are created when you verify your address.',
                      'Une adresse vérifiée suffit pour vos projets personnels et vos organisations. La vérification crée votre compte si nécessaire.',
                    )}
            </p>
          )}
          {!sent && (
            <GoogleAccount status={access.status} welcome onFlow={setGoogle} fr={fr} save={noDraft} />
          )}
          {googleOnly && error && <p role="alert">{error}</p>}
          {!googleOnly && !google && (
            <>
              {sent ? (
                <label>
                  {t('8-digit code', 'Code à 8 chiffres')}
                  <input
                    key="otp"
                    required
                    autoFocus
                    value={code}
                    inputMode="numeric"
                    pattern="[0-9]{8}"
                    autoComplete="one-time-code"
                    onChange={(e) => enter(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  />
                </label>
              ) : (
                <label>
                  {t('Account email', 'Adresse e-mail')}
                  <input
                    type="email"
                    required
                    value={email}
                    maxLength={254}
                    autoComplete="email"
                    onChange={(e) => address(e.target.value)}
                  />
                </label>
              )}
              {(error || access.status.error) && <p role="alert">{error || access.status.error}</p>}
              <button className="sb dark" disabled={access.pending || (sent && code.length !== 8)}>
                {sent ? t('Sign in', 'Se connecter') : t('Send sign-in code', 'Envoyer le code')}{' '}
                <ArrowRight size={17} />
              </button>
              {sent && (
                <button
                  type="button"
                  className="wel-link"
                  disabled={access.pending}
                  onClick={() => {
                    next(false)
                    enter('')
                    access.clearError()
                  }}
                >
                  {t('Change email or resend', 'Modifier l’adresse ou renvoyer')}
                </button>
              )}
            </>
          )}
        </form>
        <button className="wel-guest" disabled={access.pending || (googleOnly && google)} onClick={guest}>
          {t('Continue on this device as a guest', 'Continuer en tant qu’invité')}
        </button>
      </main>
    </div>
  )
}
