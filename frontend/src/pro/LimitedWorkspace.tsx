import { OrganisationSwitcher } from '../features/teams/OrganisationSwitcher'
import { useEffect, useState } from 'react'
import { CalendarDays, CircleUserRound, Eye, Files } from 'lucide-react'
import { PlanDialog, type useAccess } from '../features/plans/Billing'
import { policy, PolicyContext } from '../Policy'
import { desktop, desktopWindow } from '../platform'
import WindowControls from '../WindowControls'
import { workspaceAccess } from '../workspaceAccess'
import { Agenda } from '../features/planner/Agenda'
import { SharedReviews } from '../features/teams/SharedReviews'
import './limitedWorkspace.css'

// This workspace has no project document. Opening the account panel or closing
// a native window must never create a draft on behalf of a reviewer.
const noDocument = async () => {}
export function LimitedWorkspace({ access }: { access: ReturnType<typeof useAccess> }) {
  const { status, language } = access
  const can = workspaceAccess(status)
  const fr = language === 'fr' || (language === 'auto' && navigator.language.startsWith('fr'))
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = policy(
    access.current,
    status.matrix,
    undefined,
    fr,
    status.packs,
    status.signedIn,
    status.packIssues,
    can,
  )
  const [choosing, choose] = useState(false)
  const [account, show] = useState(location.hash === '#settings')
  const [projects, select] = useState(location.hash === '#projects')
  const [error, warn] = useState('')
  const jobs = can('jobs.read')
  const shared = can('reviews.read') && status.email
  const reviews = shared && (projects || !jobs)
  useEffect(() => {
    const changed = () => {
      select(location.hash === '#projects')
      show(location.hash === '#settings')
    }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  return (
    <PolicyContext.Provider value={rights}>
      <div className="ss limited-workspace" lang={fr ? 'fr' : 'en'}>
        {choosing && <OrganisationSwitcher status={status} fr={fr} save={noDocument} close={() => choose(false)} />}
        <header>
          {status.signedIn ? <button className="sb" aria-label={t('Switch workspace','Changer d’espace')} onClick={() => choose(true)}>
            {status.workspace?.organisation?.name || t('Workspaces','Espaces')}
          </button> : <strong>Social Studio</strong>}
          <span className="spacer ws-drag" />
          <button className="sb" type="button" onClick={() => show(true)}>
            <CircleUserRound size={17} aria-hidden /> {t('Account', 'Compte')}
          </button>
          {desktop && (
            <WindowControls fr={fr} host={desktopWindow} save={noDocument} busy={false} warn={warn} />
          )}
        </header>
        <main>
          {error && <p role="alert">{error}</p>}
          {jobs || shared ? (
            <>
              <div className="limited-tools">
                <span>
                  <Eye size={17} aria-hidden /> {t('Review access', 'Accès en lecture')}
                </span>
                {shared &&
                  jobs &&
                  (reviews ? (
                    <a className="sb" href="#planner">
                      <CalendarDays size={17} aria-hidden /> {t('Planner', 'Planning')}
                    </a>
                  ) : (
                    <a className="sb" href="#projects">
                      <Files size={17} aria-hidden /> {t('Shared with me', 'Partagés avec moi')}
                    </a>
                  ))}
              </div>
              {reviews && status.email ? (
                <SharedReviews email={status.email} fr={fr} />
              ) : (
                <Agenda
                  lang={fr ? 'fr' : 'en'}
                  allowAutomatic={false}
                  projects={[]}
                  workspace="Social Studio"
                />
              )}
            </>
          ) : (
            <section className="ws-empty" role="status">
              <h1>{t('Workspace unavailable', 'Espace indisponible')}</h1>
              <p>
                {t(
                  'Check your connection or contact the workspace owner to restore access.',
                  'Vérifiez votre connexion ou contactez le propriétaire pour retrouver l’accès.',
                )}
              </p>
              <button
                className="sb"
                type="button"
                disabled={access.pending}
                onClick={() => void access.check()}
              >
                {t('Check access', 'Vérifier l’accès')}
              </button>
            </section>
          )}
        </main>
      </div>
      {account && <PlanDialog access={access} close={() => show(false)} save={noDocument} />}
    </PolicyContext.Provider>
  )
}
