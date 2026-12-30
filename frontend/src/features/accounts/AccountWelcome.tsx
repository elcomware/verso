import coral from '../workspace/showcase/coral-1.jpg'
import violet from '../workspace/showcase/violet-1.jpg'
import { useDisplayMode } from '../workspace/DisplayMode'
import { Dialog } from '../../ui/UI'
import '../../ui/folio/folio.css'
import './welcome.css'
import { Monitor, ArrowRight, CircleHelp, ChevronDown, Globe, ArrowLeft } from 'lucide-react'
import { welcomeTemplate } from './welcomeRoute'
import { carousels, slideCover } from '../creative/collections'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { useState } from 'react'
import { accountText } from './accountMessages'
import { features } from '../../app/release'
import { GoogleAccount } from '../google/GoogleAccount'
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
  const [signingIn, setSigningIn] = useState(false)
  const [error, warn] = useState('')
  const local =
    status.localWorkspaces &&
    !status.localProfile &&
    !status.signedIn &&
    localNamespace() === profileKeys.device
  const [naming, setNaming] = useState(false)
  const [missing, setMissing] = useState(false)
  const back = () => {
    setNaming(false)
    setMissing(false)
    warn('')
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.wel-local-start')?.focus())
  }
  const profileKey = localNamespace() + '.profile'
  const [savedName] = useState(() => {
    if (local) {
      try {
        const value = JSON.parse(localStorage.getItem(profileKey) ?? 'null')
        if (typeof value === 'string') return value.trim()
      } catch {}
    }
    return ''
  })
  const [name, setName] = useState('')
  const fr = language === 'fr' || (language === 'auto' && navigator.language.startsWith('fr'))
  const mode = useDisplayMode(fr)
  const [help, showHelp] = useState(false)
  const [, , appearance] = mode.options.find(([value]) => value === mode.selected)!
  const ModeIcon = mode.options.find(([value]) => value === mode.selected)![1]
  const t = accountText(fr)
  const temporary = !status.localGoogle && status.googleOnly
  const google = features.google && (status.accountEnabled || status.localGoogle)
  const description = !google
    ? t('guestWelcome')
    : status.localGoogle
      ? t('localWelcome')
      : t(temporary ? 'temporaryWelcome' : 'hostedWelcome')
  const busy = access.pending || signingIn
  const heading = naming
    ? fr
      ? 'Profil local'
      : 'Local profile'
    : signingIn
      ? t('signInGoogle')
      : !web
        ? t('welcome')
        : google
          ? fr
            ? 'Connexion ou inscription'
            : 'Sign in or sign up'
          : fr
            ? 'Commencer gratuitement'
            : 'Start for free'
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
        <main className="wel-card">
          <section className="wel-form">
            {template && (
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
                  <small>{fr ? 'Modèle sélectionné' : 'Selected template'}</small>
                </span>
              </div>
            )}
            {naming && <Monitor className="profile-icon" />}
            <h1>
              {!signingIn && !naming && !template ? (
                <>
                  {fr ? 'Bienvenue sur ' : 'Welcome to '}
                  <em>Verso</em>
                </>
              ) : (
                heading
              )}
            </h1>
            {!signingIn && !naming && (
              <p>
                {web && !google
                  ? fr
                    ? 'La connexion est indisponible sur ce serveur. Vous pouvez continuer en tant qu’invité.'
                    : 'Sign-in is unavailable on this server. You can still get started as a guest.'
                  : google && local
                    ? fr
                      ? 'Connectez-vous à votre espace ou créez un profil pour travailler hors ligne sur cet appareil.'
                      : 'Sign in to your workspace or create a profile to work offline on this device.'
                    : description}
                {features.drive &&
                  google &&
                  !local &&
                  ' ' + t(temporary ? 'driveOptional' : 'driveLater')}
              </p>
            )}
            {google && !naming && (
              <GoogleAccount status={status} welcome onFlow={setSigningIn} fr={fr} save={noDraft} />
            )}
            {local &&
              !signingIn &&
              (naming ? (
                <form
                  className="wel-local"
                  noValidate
                  onKeyDown={e=>{if(e.key==='Escape'&&!busy){e.preventDefault();back()}}}
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (busy) return
                    if (!name.trim()) {
                      setMissing(true)
                      event.currentTarget.querySelector('input')?.focus()
                      return
                    }
                    try {
                      localStorage.setItem(profileKey, JSON.stringify(name.trim()))
                      guest()
                    } catch {
                      warn(
                        fr
                          ? 'Impossible d’enregistrer le profil sur cet appareil.'
                          : 'Could not save this profile on your device.',
                      )
                    }
                  }}
                >
                  <p>
                    {fr
                      ? 'Nommez votre profil invité pour vos espaces locaux. Vous gardez vos projets sur cet appareil, sans connexion Google ni synchronisation.'
                      : 'Name your guest profile for your local workspaces. Your projects stay on this device without Google sign-in or sync.'}
                  </p>
                  <label>
                    {fr ? 'Nom affiché' : 'Display name'}
                    <input
                      autoFocus
                      required
                      maxLength={28}
                      value={name}
                      aria-invalid={missing}
                      aria-describedby={missing?'local-name-error':undefined}
                      onChange={event=>{setName(event.target.value);setMissing(false)}}
                    />
                  </label>
                  {missing && <small id="local-name-error" role="alert">{fr?'Saisissez un nom.':'Enter a display name.'}</small>}
                  <button className="sb dark" disabled={busy}>
                    {fr ? 'Enregistrer et continuer' : 'Save and continue'}
                  </button>
                  <button
                    type="button"
                    className="sb"
                    onClick={back}
                  >
                    {fr ? 'Retour' : 'Back'}
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className={'sb wel-local-start' + (!google ? ' dark' : '')}
                  disabled={busy}
                  onClick={() => (savedName ? guest() : setNaming(true))}
                >
                  <Monitor size={18} />
                  {savedName
                    ? (fr ? 'Continuer avec le profil local de ' : 'Continue with local profile · ') +
                      savedName
                    : fr
                      ? 'Créer un profil local'
                      : 'Create local profile'}
                </button>
              ))}
            {error && <p role="alert">{error}</p>}
          </section>
          {(!local || !savedName) && !naming && (
            <>
              <div className="wel-or">{fr ? 'ou' : 'or'}</div>
              <button
                type="button"
                className="wel-guest"
                aria-label={t('guest')}
                disabled={busy}
                onClick={guest}
              >
                {fr ? 'Continuer en tant qu’invité' : 'Continue as guest'} <ArrowRight size={17} />
              </button>
            </>
          )}
        </main>
        <footer className="welcome-options">
          <label>
            <Globe size={17} />
            {fr ? 'Français' : 'English'}
            <ChevronDown size={14} />
            <select
              aria-label={fr ? 'Langue' : 'Language'}
              value={language}
              onChange={(e) => access.changeLanguage(e.target.value)}
            >
              <option value="auto">{fr ? 'Système' : 'System'}</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
          <label>
            <ModeIcon size={17} />
            {appearance}
            <ChevronDown size={14} />
            <select
              aria-label={mode.title}
              value={mode.selected}
              onChange={(e) => mode.choose(e.target.value as typeof mode.selected)}
            >
              {mode.options.map(([value, , label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => showHelp(true)}>
            <CircleHelp size={17} />
            {fr ? 'Aide' : 'Help'}
          </button>
        </footer>
        {mode.warning && <small role="status">{mode.warning}</small>}
      </div>
      <div className="welcome-art" aria-hidden="true" />
      {help && (
        <Dialog
          title={fr ? 'Aide à la connexion' : 'Sign-in help'}
          close={() => showHelp(false)}
          width={430}
        >
          <p>
            {fr
              ? 'Le mode invité et les profils locaux conservent vos projets sur cet appareil. Exportez une copie .verso avant de changer d’appareil.'
              : 'Guest and local profiles keep projects on this device. Export a .verso copy before changing devices.'}
          </p>
          <p>
            {google
              ? description
              : fr
                ? 'Google n’est pas configuré sur cet appareil.'
                : 'Google sign-in is not configured on this device.'}
          </p>
          <button className="sb dark" type="button" onClick={()=>showHelp(false)}>{fr?'Compris':'Got it'}</button>
        </Dialog>
      )}
    </div>
  )
}
