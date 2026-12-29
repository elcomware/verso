import { Building2, ChevronDown, FolderClosed, Image, Plus, Settings2, SwatchBook } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Nav } from '../../app/types'
import { usePolicy } from '../../app/Policy'
import './home.css'

type Props = {
  go: Nav
  workspaceName: string
  switchWorkspace?: () => void
  addWorkspace?: () => void
  username: string
  children?: ReactNode
}
export function Home({
  go, workspaceName, switchWorkspace, addWorkspace, username, children,
}: Props) {
  const {fr} = usePolicy()
  const date = new Date()
  const greeting = fr ? (date.getHours() < 18 ? 'Bonjour' : 'Bonsoir')
    : 'Good ' + (date.getHours() < 12 ? 'morning' : date.getHours() < 18 ? 'afternoon' : 'evening')
  return (
    <div className="sh-home sv-home">
      <div className="sx sh-top">
        <div>
          <div className="slabel">
            {date.toLocaleDateString(fr ? 'fr-FR' : 'en-GB', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
          </div>
          <h1>{greeting}{username ? ', ' + username.split(' ')[0] : ''}</h1>
        </div>
        <span className="spacer" />
        <button type="button" className="sb" onClick={() => go('projects')}>
          <FolderClosed />{fr?'Mes projets':'My projects'}
        </button>
        <button type="button" className="sb dark" onClick={() => go('create')}>
          <Plus />{fr?'Nouveau contenu':'New content'}
        </button>
      </div>
      {switchWorkspace && (
        <div className="ws-client-bar">
          <button className="ws-current-client" type="button" onClick={switchWorkspace} title={workspaceName}>
            <Building2 />
            <span>
              <small>{fr ? 'Organisations et clients' : 'Organisations & clients'}</small>
              <strong>{workspaceName}</strong>
            </span>
            <ChevronDown />
          </button>
          {addWorkspace && <button data-access="action.workspace.add_client" type="button" onClick={addWorkspace}>
            <Plus /> {fr ? 'Ajouter un client' : 'Add client'}
          </button>}
          <button data-access="action.workspace.brand_kit" type="button" onClick={() => go('brand')}>
            <SwatchBook /> {fr ? 'Kit de marque' : 'Brand kit'}
          </button>
        </div>
      )}
      {children || <section className="sv-overview">
        <h2>{fr ? 'Votre espace' : 'Your workspace'}</h2>
        <button data-access="tool.media" className="sb" onClick={() => go('media')}>
          <Image />{fr ? 'Médiathèque' : 'Media library'}
        </button>
        <button className="sb" onClick={() => go('settings')}>
          <Settings2 />{fr ? 'Préférences' : 'Workspace settings'}
        </button>
      </section>}
    </div>
  )
}
