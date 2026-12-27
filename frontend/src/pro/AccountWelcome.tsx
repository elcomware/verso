import { useState } from 'react'
import { accountText } from '../accountMessages'
import { features } from '../features/release'
import { GoogleAccount } from '../features/google/GoogleAccount'
import type { useAccess } from '../features/plans/Billing'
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
  const { language, status } = access
  const [signingIn, setSigningIn] = useState(false)
  const [error, warn] = useState('')
  const fr = language === 'fr' || (language === 'auto' && navigator.language.startsWith('fr'))
  const t = accountText(fr)
  const temporary = !status.localGoogle && status.googleOnly
  const description = !features.google
    ? t('guestWelcome')
    : status.localGoogle
      ? t('localWelcome')
      : t(temporary ? 'temporaryWelcome' : 'hostedWelcome')
  const busy = access.pending || signingIn
  return (
    <div className="ss ss-welcome" lang={fr ? 'fr' : 'en'}>
      <header className="wel-top">
        <Mark />
        <span className="spacer ws-drag" />
        {desktop && (
          <WindowControls fr={fr} host={desktopWindow} save={noDraft} busy={busy} warn={warn} />
        )}
      </header>
      <main className="wel-card">
        <section className="wel-form">
          <h1>{t(signingIn ? 'signInGoogle' : 'welcome')}</h1>
          {!signingIn && (
            <p>
              {description}
              {features.drive && features.google && ' ' + t(temporary ? 'driveOptional' : 'driveLater')}
            </p>
          )}
          {features.google && (
            <GoogleAccount status={status} welcome onFlow={setSigningIn} fr={fr} save={noDraft} />
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <button type="button" className="wel-guest" disabled={busy} onClick={guest}>
          {t('guest')}
        </button>
      </main>
    </div>
  )
}
