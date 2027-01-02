import coral from '../workspace/showcase/coral-1.jpg'
import violet from '../workspace/showcase/violet-1.jpg'
import { WelcomeOptions } from './WelcomeOptions'
import { deviceProfileName, isProfileSpace } from './deviceProfiles'
import { LocalProfiles, createProfile, enterGuest } from './LocalProfiles'
import { Dialog } from '../../ui/UI'
import '../../ui/folio/folio.css'
import './welcome.css'
import {
  Monitor,
  ArrowRight,
  Clock,
  ExternalLink,
  Files,
  Globe,
  Laptop,
  Loader,
  Server,
  ShieldCheck,
  Users,
  WifiOff,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react'
import { welcomeTemplate } from './welcomeRoute'
import { carousels, slideCover } from '../creative/collections'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { useEffect, useState, type FormEvent } from 'react'
import { accountText } from './accountMessages'
import { features } from '../../app/release'
import { GoogleAccount, type WelcomeFlow } from '../google/GoogleAccount'
import type { useAccess } from '../plans/Billing'
import { desktop, desktopWindow, localNamespace } from '../../adapters/platform'
import WindowControls from '../../app/WindowControls'
import { Mark } from '../../ui/UI'
import '../teams/organisationSwitch.css'

const noDraft = async () => {}
export function AccountWelcome({
  access,
  guest,
  web = false,
}: {
  access: ReturnType<typeof useAccess>
  guest: () => void
  web?: boolean
}) {
  const { language, status } = access
  const template = web && welcomeTemplate()
  const [flow, setFlow] = useState<WelcomeFlow>('login')
  const [error, warn] = useState('')
  const local =
    !!status.localWorkspaces &&
    !status.localProfile &&
    !status.signedIn &&
    (localNamespace() === profileKeys.device || isProfileSpace(localNamespace()) || status.localOrganisation?.guest)
  const [naming, setNaming] = useState(false)
  const [switching, switchUser] = useState(false)
  const [saving, save] = useState(false)
  const [missing, setMissing] = useState(false)
  const profileKey = localNamespace() + '.profile'
  const [savedName] = useState(() => (local ? deviceProfileName(localNamespace()) : ''))
  const [name, setName] = useState('')
  const fr = language === 'fr' || (language === 'auto' && navigator.language.startsWith('fr'))
  const tr = (en: string, french: string) => (fr ? french : en)
  const t = accountText(fr)
  const [help, showHelp] = useState(false)
  const google = features.google && (status.accountEnabled || status.localGoogle)
  const server = features.google && !google && status.editableServer
  const [offline, disconnect] = useState(!navigator.onLine && !!google)
  useEffect(() => {
    const lost = () => {
      if (google) disconnect(true)
    }
    window.addEventListener('offline', lost)
    return () => window.removeEventListener('offline', lost)
  }, [google])
  const [authorizing, block] = useState(false)
  const busy = access.pending || authorizing || saving
  const back = () => {
    if (naming) setNaming(false)
    else switchUser(false)
    setMissing(false)
    warn('')
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLButtonElement>(naming && switching ? '.wel-another' : '.wel-local-start')
        ?.focus(),
    )
  }
  const start = () => {
    setFlow('login')
    setNaming(true)
  }
  const view = naming
    ? missing
      ? 'localname'
      : 'profile'
    : switching
      ? 'switchuser'
      : offline
        ? 'offline'
        : flow !== 'login'
          ? flow
          : savedName
            ? 'return'
            : template
              ? 'web'
              : web && !google
                ? 'guest'
                : 'login'
  const titles = {
    profile: tr('Local profile', 'Profil local'),
    localname: tr('Local profile', 'Profil local'),
    return: tr('Welcome back', 'Bon retour'),
    switchuser: tr('Choose a profile', 'Choisir un profil'),
    waiting: tr('Continue in your browser', 'Continuez dans le navigateur'),
    code: tr('Confirm sign-in', 'Confirmer la connexion'),
    limit: tr('Device limit reached', 'Limite d’appareils atteinte'),
    server: tr('Connect a server', 'Connecter un serveur'),
    servererror: tr('Connect a server', 'Connecter un serveur'),
    expired: tr('Sign in again', 'Reconnectez-vous'),
    denied: tr('Sign-in cancelled', 'Connexion annulée'),
    offline: tr('You’re offline', 'Vous êtes hors ligne'),
    web: tr('Start with this template', 'Commencer avec ce modèle'),
  }
  const Icon = (
    {
      profile: Monitor,
      localname: Monitor,
      waiting: ExternalLink,
      expired: Clock,
      limit: Laptop,
      offline: WifiOff,
      server: Server,
      servererror: Server,
      denied: ShieldCheck,
      web: Files,
      guest: Laptop,
    } as Partial<Record<typeof view, typeof Monitor>>
  )[view]
  const guestAllowed =
    !naming &&
    !switching &&
    ((!savedName || offline) && ['login', 'guest', 'web', 'limit', 'failed', 'offline'].includes(view) ||
      local&&!!savedName&&view==='return')
  const guestButton = (
    <button
      type="button"
      className="wel-guest"
      aria-label={t('guest')}
      disabled={busy}
      onClick={()=>{if(local&&savedName){
        save(true);warn('')
        void enterGuest(fr).catch(()=>{save(false);warn(tr('Could not open the isolated guest space.','Impossible d’ouvrir l’espace invité isolé.'))})
      }else guest()}}
    >
      {tr('Continue as guest', 'Continuer en tant qu’invité')} <ArrowRight size={17} />
    </button>
  )
  const form = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const label = name.trim()
    if (!label || /[\u0000-\u001f\u007f]/.test(label)) {
      setMissing(true)
      e.currentTarget.querySelector('input')?.focus()
      return
    }
    warn('')
    save(true)
    try {
      if (switching||status.localOrganisation?.guest) await createProfile(label, fr)
      else {
        localStorage.setItem(profileKey, JSON.stringify(label))
        guest()
      }
    } catch {
      warn(
        tr(
          'Could not save this profile. Check the name and device storage, then try again.',
          'Impossible d’enregistrer ce profil. Vérifiez le nom et le stockage de l’appareil.',
        ),
      )
    } finally {
      save(false)
    }
  }
  return (
    <div className="ss ss-welcome folio" lang={fr ? 'fr' : 'en'}>
      <div className="welcome-sheet">
        <header className="wel-top">
          <Mark size={38} />
          <span className="spacer ws-drag" />
          {web && (
            <button
              className="wel-back"
              disabled={busy}
              onClick={() => {
                location.hash = template ? 'landing/templates' : 'landing'
              }}
            >
              <ArrowLeft size={16} />
              {fr ? 'Retour au site' : 'Back to website'}
            </button>
          )}
          {desktop && (
            <WindowControls fr={fr} host={desktopWindow} save={noDraft} busy={busy} warn={warn} />
          )}
        </header>
        <main className="wel-card" data-welcome-state={view}>
          <section
            className="wel-form"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !busy && (naming || switching)) {
                e.preventDefault()
                back()
              }
            }}
          >
            {Icon && <Icon className="profile-icon" size={24} />}
            <h1>
              {view in titles ? (
                titles[view as keyof typeof titles]
              ) : (
                <>
                  {fr ? 'Bienvenue sur ' : 'Welcome to '}
                  <em>Verso</em>
                </>
              )}
            </h1>
            {naming ? (
              <form className="wel-local" noValidate onSubmit={form}>
                <p>
                  {missing
                    ? tr(
                        'Choose a name for your profile on this device.',
                        'Choisissez un nom de profil pour cet appareil.',
                      )
                    : tr(
                        'Your projects stay on this device. You can work offline without a Google account.',
                        'Vos projets restent sur cet appareil. Vous pouvez travailler hors ligne sans compte Google.',
                      )}
                </p>
                <label>
                  {tr('Display name', 'Nom affiché')}
                  <input
                    autoFocus
                    required
                    maxLength={28}
                    value={name}
                    aria-invalid={missing}
                    aria-describedby={missing ? 'local-name-error' : undefined}
                    onChange={(e) => {
                      setName(e.target.value)
                      setMissing(false)
                      warn('')
                    }}
                  />
                </label>
                {missing && (
                  <small id="local-name-error" role="alert">
                    {tr('Enter a display name to continue.', 'Saisissez un nom pour continuer.')}
                  </small>
                )}
                <button className="sb dark" disabled={busy}>
                  {tr('Save and continue', 'Enregistrer et continuer')} <ArrowRight size={17} />
                </button>
                <button className="sb wel-quiet" type="button" disabled={busy} onClick={back}>
                  <ArrowLeft size={16} />
                  {tr('Back', 'Retour')}
                </button>
              </form>
            ) : switching ? (
              <LocalProfiles
                fr={fr}
                current={status.localOrganisation?.id ?? 'personal'}
                resume={guest}
                create={start}
                back={back}
              />
            ) : (
              <>
                {view === 'return' && (
                  <p>
                    {tr(
                      'Choose how you’d like to open your workspace.',
                      'Choisissez comment ouvrir votre espace.',
                    )}
                  </p>
                )}
                {view === 'offline' && (
                  <p>
                    {tr(
                      'You can keep working with projects on this device. Reconnect to sign in with Google.',
                      'Continuez sur cet appareil. Reconnectez-vous pour utiliser Google.',
                    )}
                  </p>
                )}
                {view === 'web' && template && (
                  <div className="wel-choice">
                    <img
                      src={
                        template === 'coral'
                          ? coral
                          : template === 'violet'
                            ? violet
                            : slideCover(template, 0)
                      }
                      alt=""
                      width="50"
                      height="50"
                    />
                    <span>
                      {carousels[template].name}
                      <small>{tr('Selected template', 'Modèle sélectionné')}</small>
                    </span>
                  </div>
                )}
                {view === 'guest' && (
                  <p>
                    {tr(
                      'Google sign-in is unavailable on this server. You can work as a guest in this browser.',
                      'La connexion Google est indisponible sur ce serveur. Vous pouvez continuer en tant qu’invité.',
                    )}
                  </p>
                )}
                {(view === 'login' || view === 'failed') && (
                  <p>
                    {google && local
                      ? tr(
                          'Sign in to your workspace or create a profile to work offline on this device.',
                          'Connectez-vous à votre espace ou créez un profil pour travailler hors ligne sur cet appareil.',
                        )
                      : t(
                          !google
                            ? 'guestWelcome'
                            : status.localGoogle
                              ? 'localWelcome'
                              : status.googleOnly
                                ? 'temporaryWelcome'
                                : 'hostedWelcome',
                        )}
                  </p>
                )}

                {view === 'guest' && guestAllowed && guestButton}
                {(google || server) && !offline && (
                  <GoogleAccount
                    status={status}
                    welcome
                    onFlow={setFlow}
                    onBusy={block}
                    fr={fr}
                    save={noDraft}
                    onLocal={local && !savedName ? start : undefined}
                  />
                )}
                {local && (flow === 'login' || offline) && (
                  <button
                    type="button"
                    className={'sb wel-local-start' + (!google || offline ? ' dark' : '')}
                    disabled={busy}
                    aria-label={
                      savedName
                        ? tr('Continue with local profile · ', 'Continuer avec le profil local de ') +
                          savedName
                        : tr('Create local profile', 'Créer un profil local')
                    }
                    onClick={() => (savedName ? guest() : start())}
                  >
                    <Monitor size={18} />
                    {savedName
                      ? tr('Continue locally as ', 'Continuer avec ') + savedName
                      : tr('Create a local profile', 'Créer un profil local')}
                  </button>
                )}
                {(savedName && view === 'return' || status.localOrganisation?.guest) && (
                  <button className="sb wel-quiet" onClick={() => switchUser(true)}>
                    {tr('Switch profile', 'Changer de profil')} <ArrowRight size={15} />
                  </button>
                )}
                {offline && (
                  <button
                    className="sb"
                    onClick={() => {
                      if (navigator.onLine) {
                        setFlow('login')
                        disconnect(false)
                        warn('')
                      } else
                        warn(
                          tr(
                            'Still offline. Check the connection and try again.',
                            'Toujours hors ligne. Vérifiez votre connexion.',
                          ),
                        )
                    }}
                  >
                    <RefreshCw size={16} aria-hidden/>{tr('Check connection', 'Vérifier la connexion')}
                  </button>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </section>
          {guestAllowed && view !== 'guest' && (
            <>
              <div className="wel-or">{fr ? 'ou' : 'or'}</div>
              {guestButton}
            </>
          )}
        </main>
        <WelcomeOptions
          fr={fr}
          language={language}
          change={access.changeLanguage}
          help={() => showHelp(true)}
        />
      </div>
      <div className="welcome-art" aria-hidden="true" />
      {help && (
        <Dialog
          title={tr('Ways to use Verso', 'Utiliser Verso')}
          close={() => showHelp(false)}
          closeLabel={tr('Close', 'Fermer')}
          width={540}
        >
          <div className="wel-help">
            <section>
              <Globe />
              <div>
                <strong>{tr('Google sign-in', 'Connexion Google')}</strong>
                <p>
                  {google
                    ? tr(
                        'Use your Google account. Drive backup is optional.',
                        'Utilisez votre compte Google. La sauvegarde Drive est facultative.',
                      )
                    : tr(
                        'Not configured here. Ask your administrator for the account server address.',
                        'Non configurée. Demandez l’adresse du serveur à votre administrateur.',
                      )}
                </p>
              </div>
            </section>
            <section>
              <Monitor />
              <div>
                <strong>{tr('Local profile', 'Profil local')}</strong>
                <p>
                  {tr(
                    'Work offline on this device. Export a .verso copy before switching devices.',
                    'Travaillez hors ligne. Exportez une copie .verso avant de changer d’appareil.',
                  )}
                </p>
              </div>
            </section>
            <section>
              <Users />
              <div>
                <strong>{tr('Guest access', 'Accès invité')}</strong>
                <p>
                  {tr(
                    'Start without signing in. Guest work stays separate from your account projects.',
                    'Commencez sans connexion. Les projets invités restent séparés de votre compte.',
                  )}
                </p>
              </div>
            </section>
            <button className="sb dark" type="button" onClick={() => showHelp(false)}>
              {tr('Got it', 'Compris')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

// This state only represents bootstrap in progress. Membership and access
// still come exclusively from the account bridge after the reload.
export function OpeningWorkspace({ language, error }: { language: string; error?: string }) {
  const fr = language === 'fr' || (language === 'auto' && navigator.language.startsWith('fr'))
  return (
    <div className="ss ss-welcome folio" lang={fr ? 'fr' : 'en'}>
      <div className="welcome-sheet">
        <header className="wel-top">
          <Mark size={38} />
        </header>
        <main className="wel-card" data-welcome-state="signinbusy">
          <section className="wel-form">
            <Loader className="profile-icon" />
            <h1>{fr ? 'Ouverture de votre espace' : 'Opening your workspace'}</h1>
            {error ? (
              <>
                <p role="alert">{error}</p>
                <button type="button" className="sb dark" onClick={() => location.reload()}>
                  {fr ? 'Réessayer' : 'Try again'}
                </button>
                <button
                  type="button"
                  className="sb wel-quiet"
                  onClick={() => {
                    history.replaceState(null, '', '#welcome')
                    location.reload()
                  }}
                >
                  {fr ? 'Retour' : 'Back'}
                </button>
              </>
            ) : (
              <>
                <p role="status">
                  {fr
                    ? 'Restauration des projets récents et des bibliothèques connectées.'
                    : 'Restoring your recent projects and connected libraries.'}
                </p>
                <progress aria-label={fr ? 'Ouverture' : 'Opening'} />
              </>
            )}
          </section>
        </main>
      </div>
      <div className="welcome-art" aria-hidden="true" />
    </div>
  )
}
