import coral from '../workspace/showcase/coral-1.jpg'
import violet from '../workspace/showcase/violet-1.jpg'
import { ArrowLeft } from 'lucide-react'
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
  const local = status.localWorkspaces && !status.localProfile && !status.signedIn &&
    localNamespace() === profileKeys.device
  const [naming, setNaming] = useState(false)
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
  const t = accountText(fr)
  const temporary = !status.localGoogle && status.googleOnly
  const google = features.google && (status.accountEnabled || status.localGoogle)
  const description = !google
    ? t('guestWelcome')
    : status.localGoogle
      ? t('localWelcome')
      : t(temporary ? 'temporaryWelcome' : 'hostedWelcome')
  const busy = access.pending || signingIn
  const heading = naming ? (fr ? 'Profil local' : 'Local profile') : signingIn ? t('signInGoogle')
    : !web ? t('welcome') : google ? (fr ? 'Connexion ou inscription' : 'Sign in or sign up')
    : (fr ? 'Commencer gratuitement' : 'Start for free')
  return (
    <div className="ss ss-welcome" lang={fr ? 'fr' : 'en'}>
      <header className="wel-top">
        <Mark />
        <span className="spacer ws-drag" />
        {web && <button className="wel-back" disabled={busy} onClick={() => {
          location.hash = template ? 'landing/templates' : 'landing'
        }}><ArrowLeft size={16}/>{fr ? 'Retour au site' : 'Back to website'}</button>}
        {desktop && (
          <WindowControls fr={fr} host={desktopWindow} save={noDraft} busy={busy} warn={warn} />
        )}
      </header>
      <main className="wel-card">
        <section className="wel-form">
          {template && <div className="wel-choice">
            <img src={template==='coral'?coral:template==='violet'?violet:slideCover(template,0)} alt="" width="50" height="50"/>
            <span>{carousels[template].name}<small>{fr ? 'Modèle sélectionné' : 'Selected template'}</small></span>
          </div>}
          <h1>{heading}</h1>
          {!signingIn && !naming && (
            <p>
              {web && !google ? (fr ? 'La connexion est indisponible sur ce serveur. Vous pouvez continuer en tant qu’invité.' : 'Sign-in is unavailable on this server. You can still get started as a guest.') : description}
              {features.drive && google && ' ' + t(temporary ? 'driveOptional' : 'driveLater')}
            </p>
          )}
          {google && !naming && (
            <GoogleAccount status={status} welcome onFlow={setSigningIn} fr={fr} save={noDraft} />
          )}
          {local && !signingIn && (naming ? (
            <form className="wel-local" onSubmit={(event) => {
              event.preventDefault()
              if (busy || !name.trim()) return
              try {
                localStorage.setItem(profileKey, JSON.stringify(name.trim()))
                guest()
              } catch {
                warn(fr ? 'Impossible d’enregistrer le profil sur cet appareil.' : 'Could not save this profile on your device.')
              }
            }}>
              <p>{fr
                ? 'Nommez votre profil invité pour vos espaces locaux. Vous gardez vos projets sur cet appareil, sans connexion Google ni synchronisation.'
                : 'Name your guest profile for your local workspaces. Your projects stay on this device without Google sign-in or sync.'}</p>
              <label>{fr ? 'Nom affiché' : 'Display name'}
                <input autoFocus required maxLength={28} value={name}
                  onChange={(event) => setName(event.target.value)} />
              </label>
              <button className="sb dark" disabled={busy || !name.trim()}>
                {fr ? 'Enregistrer et continuer' : 'Save and continue'}
              </button>
              <button type="button" className="sb" onClick={() => { setNaming(false); warn('') }}>
                {fr ? 'Retour' : 'Back'}
              </button>
            </form>
          ) : (
            <button type="button" className="sb wel-local-start" disabled={busy}
              onClick={() => savedName ? guest() : setNaming(true)}>
              {savedName
                ? (fr ? 'Continuer avec le profil local de ' : 'Continue with local profile · ') + savedName
                : fr ? 'Créer un profil local' : 'Create local profile'}
            </button>
          ))}
          {error && <p role="alert">{error}</p>}
        </section>
        {(!local || !savedName) && !naming && (
          <button type="button" className="wel-guest" disabled={busy} onClick={guest}>
            {t('guest')}
          </button>
        )}
      </main>
    </div>
  )
}
