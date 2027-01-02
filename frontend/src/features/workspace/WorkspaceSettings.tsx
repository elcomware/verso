import { ActionIcon } from '../../ui/ActionIcon'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import {
  Building2, CalendarDays, ChevronRight, CreditCard, FilePenLine, FolderClosed, Globe, HardDrive,
  Images, Layers2, Link2, Monitor, Pencil, Send, SlidersHorizontal, Smartphone, SwatchBook, UserRound,
  ChevronLeft, MonitorSmartphone, LogOut, ShieldCheck, Activity, RefreshCw,
} from 'lucide-react'
import type { WorkProps } from './Workspace'
import { sorts, type Preferences } from './workspacePreferences'
import { useWorkspaceLook, WorkspaceAppearance } from './WorkspaceAppearance'
import { native, desktop } from '../../adapters/platform'
import { features } from '../../app/release'
import { profileKeys } from '../../adapters/profileKeys'
import { workspaceLabel } from './workspaceLabels'
import type { Summary } from '../projects/model'
import { usePolicy } from '../../app/Policy'
import { GoogleAccount } from '../google/GoogleAccount'
import { PlanList } from '../plans/PlanList'
import { accountText } from '../accounts/accountMessages'
import { DisplayMode } from './DisplayMode'
import { PreferenceSync } from '../teams/PreferenceSync'
import { Watermarks } from '../export/Watermarks'
const PlanAdmin=lazy(()=>import('../plans/PlanAdmin').then(m=>({default:m.PlanAdmin})))
const WorkspaceMembers=lazy(()=>import('../teams/WorkspaceMembers'))
const DevicePermissions=lazy(()=>import('./DevicePermissions'))
const DeviceDiagnostics=lazy(()=>import('./DeviceDiagnostics'))
const BackupHistory=lazy(()=>import('./BackupHistory').then(m=>({default:m.BackupHistory})))
const DeviceStorage=lazy(()=>import('./DeviceStorage'))
const DeviceOffline=lazy(()=>import('./DeviceOffline'))
const DiagnosticSettings=lazy(()=>import('../diagnostics/DiagnosticSettings'))
const WritingSettings=lazy(()=>import('../spelling/WritingSettings'))
import { useSettingsSection } from './useSettingsSection'
import { InterfacePreferences } from './InterfacePreferences'
import { IdentityDialog } from './IdentityDialog'

export function WorkspaceSettings({
  devices,
  signOut,

  device,
  connections,
  x,
  manage,
  initialTab = '',
  prefs,
  onPrefs,
  username,
  team,
  picture,
  avatar,
  saveProfile,
  saveTeam,
  look,
}: {
  devices:()=>void
  signOut:()=>void
  x: WorkProps
  device: {projects:Summary[]; stars:string[]; actions:import('./DeviceStorage').DeviceActions}
  connections: () => void
  manage: () => void
  initialTab?: string
  prefs: Preferences
  onPrefs: (p: Preferences) => void
  username: string
  team: string
  picture: ReactNode
  avatar: string
  saveProfile: (s: string, pic: string) => boolean
  saveTeam: (s: string) => boolean
  look: ReturnType<typeof useWorkspaceLook>
}) {
  const {tab,section,compact,back,choose}=useSettingsSection(initialTab)
  const [admin,showAdmin]=useState(false)
  const [modal,M]=useState<'profile'|'workspace'>()
  const edit=(profile:boolean)=>M(profile?'profile':'workspace')
  const currentRights=usePolicy()
  const status = x.accountStatus
  const { fr, rules, pages } = currentRights
  const t=(en:string,french:string)=>fr?french:en
  const localGoogle = features.google && status.localGoogle
  const plans = features.plans && !status.googleOnly
  const hosting = features.teams && !status.localGoogle
  const publishing = features.planner && currentRights.can('jobs.read')
  const profileLabel = plans
    ? fr ? 'Profil et abonnement' : 'Profile and plan'
    : fr ? 'Profil' : 'Profile'
  const access = fr
    ? (x.previewPlan ? 'Aperçu de ' : 'Offre ') + x.currentPlan
    : x.currentPlan + (x.previewPlan ? ' preview' : ' plan')
  const account = accountText(fr)
  const accountLabel = account(status.signedIn ? 'manage' : 'signIn')
  const hostedSettings = hosting && !status.googleOnly && (features.google || status.signedIn)
  const identity = localGoogle ? !!status.localProfile : !!status.signedIn
  const identityText = identity
    ? localGoogle || status.googleOnly ? t('Signed in with Google','Connecté avec Google') : t('Signed in to Verso','Connecté à Verso')
    : t('Signed out · Local profile','Déconnecté · Profil local')
  const allowances = rules
    ? [
        pages + (fr ? ' pages par création' : ' pages per design'),
        ...(features.teams && status.projectSync ? [rules.projects + (fr ? ' projets synchronisés' : ' synced projects')] : []),
        ...(publishing ? [rules.queue + (fr ? ' envois en attente' : ' pending deliveries')] : []),
      ].join(' · ')
    : [pages + (fr ? ' pages par création' : ' pages per design'),
       currentRights.enabled('wizard') && (fr?'Assistant de contenu':'Content wizard'),
       ['png','jpg','webp','zip','pdf','mp4'].filter(kind=>currentRights.exportable(kind,1)).join(', ').toUpperCase(),
      ].filter(Boolean).join(' · ')
  const planDescription=x.previewPlan
    ? t('Try any plan for this session without paying.','Essayez les offres sans achat pendant cette session.')
    : allowances
  const planActions=<>
    <button className="sb" onClick={x.account}><CreditCard size={16}/>{t('Plan details','Détails de l’offre')}</button>
    {status.planOwner&&status.signedIn&&!status.organisationId&&<>
      <button className="sb" onClick={()=>{choose('Account');showAdmin(true)}}>{t('Manage plan settings','Gérer les offres')}</button>
      {admin&&<Suspense fallback={<progress/>}>
        <PlanAdmin quick={{fr}} refresh={x.refreshAccount} close={()=>showAdmin(false)}/>
      </Suspense>}
    </>}
  </>
  const deviceUsage=status.deviceLimit&&status.devicesUsed!=null
    ? t(status.devicesUsed+' / '+status.deviceLimit+' devices in use',status.devicesUsed+' / '+status.deviceLimit+' appareils utilisés')
    : undefined
  const update = (change: Partial<Preferences>) => onPrefs({ ...prefs, ...change })
  const zones = Array.from(new Set([prefs.zone, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])]))
  const Device = desktop ? Monitor : native ? Smartphone : Globe
  const organisation=status.localOrganisation||status.workspace?.organisation
  const guest=!!status.localOrganisation?.guest
  const workspaceName = guest?t('Guest workspace','Espace invité'):organisation?.name || team.trim() || t('My workspace','Mon espace')
  const workspace = (
      <div className="sx ws-identity">
        {(!organisation||guest)&&<>
        <i>{look.logo ? <img className="ws-mark" src={look.logo} alt="" /> : (look.wordmark || workspaceName)[0]}</i>
        <span>
          <strong>{workspaceName}</strong>
          <small>{t('Workspace name','Nom de l’espace')}</small>
        </span>
        </>}
        <div className="ws-identity-actions">
          {!guest&&features.teams && (status.localWorkspaces || status.signedIn) && <button className="sb" onClick={manage}><Building2 size={16}/>{fr ? 'Organisations et clients' : 'Organisations & clients'}</button>}
          {!status.localOrganisation && !status.organisationId && <button className="sb" onClick={() => edit(false)}>
            <Pencil size={16} />
            {t('Rename workspace','Renommer l’espace')}
          </button>}
          <WorkspaceAppearance look={look} name={workspaceName} />
        </div>
      </div>
  )
  const region = (
    <div className="ws-region">
      <label>
        {t('Project date language','Langue des dates')}
        <select value={prefs.language} onChange={(e) => update({ language: e.target.value })}>
          {[
            ['en-GB', 'English'],
            ['fr-FR', 'Français'],
            ['de-DE', 'Deutsch'],
            ['es-ES', 'Español'],
            ['pt-PT', 'Português'],
            ['ar', 'العربية'],
          ].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Project time zone','Fuseau horaire des projets')}
        <select value={prefs.zone} onChange={(e) => update({ zone: e.target.value })}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
    </div>
  )
  const row = (label: string, button: ReactNode) => (
    <div className="srow ws-setting-row">
      <span>{label}</span>
      {button}
    </div>
  )
  const sections = [
    ['Account','Compte',UserRound,t('Profile and sign-in','Profil et connexion')],
    ['Preferences','Préférences',SlidersHorizontal,t('Appearance and language','Apparence et langue')],
    ['Writing','Rédaction',FilePenLine,t('Writing','Rédaction')],
    ['Workspace','Espace de travail',Building2,t('Workspace and members','Espace et membres')],
    ['Publishing','Publication',Send,t('Publishing','Publication')],
    ['Permissions','Autorisations',ShieldCheck,t('Permissions','Autorisations')],
    ['Google Drive & sync','Google Drive et synchronisation',RefreshCw,t('Google Drive & sync','Google Drive et synchronisation')],
    ['Backups','Sauvegardes',FolderClosed,t('Backups','Sauvegardes')],
    ['Storage','Stockage',HardDrive,t('Storage','Stockage')],
    ['Offline access','Accès hors ligne',FolderClosed,t('Offline access','Accès hors ligne')],
    ['Diagnostics and recovery','Diagnostic et récupération',Activity,t('Diagnostics and recovery','Diagnostic et récupération')],
  ] as const
  const link=(Icon:typeof FolderClosed,name:string,hint:string,run:()=>void,accessKey?:string)=>(
    <button type="button" className="ws-destination" aria-label={name} data-access={accessKey} onClick={run}>
      <i><ActionIcon icon={Icon} size={20}/></i>
      <span><strong>{name}</strong><small>{hint}</small></span>
      <ChevronRight size={17} />
    </button>
  )
  const storage = features.teams && status.signedIn && status.projectSync
    ? t('Enable Sync project under a project title to sync it. Transfer original media separately.',
        'Activez la synchronisation sous le titre de chaque projet. Transférez les médias originaux séparément.')
    : native || localGoogle
      ? features.drive && status.localProfile
        ? t('Projects and media stay here unless you transfer them to Google Drive.',
            'Vos projets et médias restent ici sauf en cas de transfert vers Google Drive.')
        : t('Projects and media stay on this device.','Vos projets et médias restent sur cet appareil.')
      : t('Projects stay on this server. Media stays in this browser. Preferences stay here unless you sync them.',
          'Les projets restent sur ce serveur et les médias dans ce navigateur. Les préférences restent ici sauf si vous les synchronisez.')
  return (
    <div className="ws-settings ws-config" data-detail={!!section}>
      {compact&&section?
        <button type="button" className="ws-config-back" onClick={back}><ChevronLeft size={18}/>{t('Back to settings','Retour aux paramètres')}</button>
        :<h1>{t('Settings','Paramètres')}</h1>}
      <div className="ws-config-grid">
      <nav className="s-tabs ws-sections" aria-label={t('Settings sections','Rubriques des paramètres')} hidden={compact&&!!section}>
        {sections.map(([name,label,Icon,title])=>(name!=='Publishing'||publishing)&&(name!=='Google Drive & sync'||features.drive&&features.google)&&
          <div key={name}>
            {name==='Account'&&!compact&&<small>{t('Personal','Personnel')}</small>}
            {name==='Preferences'&&compact&&<small>{t('Preferences','Préférences')}</small>}
            {name==='Workspace'&&<small>{t('Workspace','Espace de travail')}</small>}
            {name==='Storage'&&<small>{t('This device','Cet appareil')}</small>}
            <button type="button" aria-label={t(name,label)} className={tab===name?'sel':''} aria-pressed={!compact&&tab===name} onClick={()=>choose(name)}>
              {name==='Account'&&compact?<><b className="ws-account-picture">{picture}</b>
                <span>{username.trim()||identityText}<small>{workspaceName}</small></span></>:
                <><ActionIcon icon={Icon} size={16} tone={name==='Writing'?'article':name==='Account'?'post':name==='Workspace'||name==='Backups'||name==='Offline access'?'infographic':name==='Publishing'||name==='Google Drive & sync'?'diagram':'slate'}/>{title}</>}
              {compact&&<ChevronRight size={15}/>}
            </button>
          </div>)}
      </nav>
      {(!compact||section)&&<div className="ws-config-current">
      {tab!=='Storage'&&tab!=='Offline access'&&<h2>{sections.find(s=>s[0]===tab)?.[3]}</h2>}
      {tab==='Google Drive & sync'&&features.drive&&features.google&&
        <GoogleAccount key={x.workspace} status={status} workspace={workspaceName} fr={fr} save={x.save}
          driveOnly projects={device.projects} openProfile={()=>choose('Account')}/>}
      {tab==='Backups'&&<Suspense fallback={<progress/>}>
        <BackupHistory key={x.workspace} fr={fr} save={x.save}/>
      </Suspense>}
      {tab==='Permissions'&&<Suspense fallback={<progress/>}>
        <DevicePermissions storage={()=>choose('Storage')}/>
      </Suspense>}
      {tab==='Diagnostics and recovery'&&<Suspense fallback={<progress/>}>
        <DeviceDiagnostics key={x.workspace} x={x}/>
      </Suspense>}
      {tab === 'Storage' && <Suspense fallback={<progress/>}>
        <DeviceStorage key={x.workspace} workspace={x.workspace} actions={device.actions}/>
      </Suspense>}
      {tab === 'Offline access' && <Suspense fallback={<progress/>}>
        <DeviceOffline key={x.workspace} workspace={x.workspace} projects={device.projects} stars={device.stars}
          status={status} actions={device.actions} save={x.save} workspaceName={workspaceName}/>
      </Suspense>}
      {tab === 'Workspace' && (
        <>
          {organisation&&!guest&&features.teams&&<Suspense fallback={<progress/>}>
            <WorkspaceMembers key={organisation.id} org={organisation} status={status} refresh={x.refreshAccount}/>
          </Suspense>}
          <section className={organisation?"ws-workspace-actions":"ws-heading"}>{workspace}</section>
          <div className="ws-account">
            <section className="ws-pane">
              <h2>{t('Workspace tools','Outils de l’espace')}</h2>
              {link(FolderClosed,t('My projects','Mes projets'),t('Content and folders','Contenus et dossiers'),()=>x.go('projects'))}
              {link(Images,workspaceLabel('Media library',fr),t('Photos and backgrounds','Photos et fonds'),()=>x.go('media'))}
              {link(SwatchBook,t('Brand kits','Kits de marque'),t('Colours, fonts and logos','Couleurs, polices et logos'),()=>x.go('brand'),'action.workspace.brand_kits')}
            </section>
            <aside>
              <h2><HardDrive size={18}/>{t('Storage and access','Stockage et accès')}</h2>
              <div className="sx ws-device">
                <Device size={19} />
                <span>
                  <strong>
                    {desktop
                      ? navigator.userAgent.includes('Linux')
                        ? t('Linux desktop','Application Linux')
                        : t('Desktop app','Application de bureau')
                      : native
                        ? t('Mobile app','Application mobile')
                        : t('Web browser','Navigateur web')}
                  </strong>
                  <small>{status.localProfile?.email || (status.signedIn ? status.email || t('Signed in','Connecté') : t('Local profile','Profil local'))}</small>
                </span>
              </div>
              <p>{storage}</p>
              <button className="sb" onClick={() => choose('Account')}>
                <UserRound /> {profileLabel}
              </button>
            </aside>
          </div>
        </>
      )}
      {tab === 'Account' && (
        <>
          <div className="ws-account" style={plans ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <div className="ws-pane ws-profile" data-signed={identity}>
              <div className="sx ws-identity">
                <b>{picture}</b>
                <span>
                  <strong>{guest?t('Guest','Invité'):username.trim() || (fr ? 'Votre profil' : 'Your profile')}</strong>
                  <small>{identity ? status.localProfile?.email || status.email || identityText : t('On this device','Sur cet appareil')}</small>
                </span>
                {!guest&&<button className="sb" onClick={() => edit(true)}>
                  <Pencil size={17} />
                  {fr ? 'Modifier le profil' : 'Edit profile'}
                </button>}
              </div>
              <h2>{t('Personal details','Informations personnelles')}</h2>
              {guest?<p>{t('Guest projects are kept separately. Use the account menu to copy a poster to a named profile.','Les projets invités sont séparés. Utilisez le menu du compte pour copier une affiche vers un profil nommé.')}</p>:<div className="ws-config-row">
                <span><strong>{t('Display name','Nom affiché')}</strong><small>{username.trim()||t('On this device','Sur cet appareil')}</small></span>
                <button className="sb" type="button" onClick={()=>edit(true)}>{t('Edit','Modifier')}</button>
              </div>}
              <div className="ws-login">
                <span data-signed={identity}>{identityText}</span>
                {hostedSettings && status.accountEnabled && (
                  <button className="sb" onClick={x.account}>
                    <UserRound /> {accountLabel}
                  </button>
                )}
                {!features.google&&hostedSettings&&status.editableServer&&!status.accountEnabled&&
                  <button className="sb" onClick={x.account}>{account('configure')}</button>}
              </div>
              {identity&&<>
                <h2>{t('Security','Sécurité')}</h2>
                {status.signedIn&&<div className="ws-config-row">
                  <span><strong>{t('Signed-in devices','Appareils connectés')}</strong><small>{[status.device||t('This device','Cet appareil'),deviceUsage].filter(Boolean).join(' · ')}</small></span>
                  <button className="sb" type="button" onClick={devices}><MonitorSmartphone size={16}/>{t('Manage devices','Gérer les appareils')}</button>
                </div>}
                {plans&&<div className="ws-membership ws-config-row">
                  <span><strong>{access}</strong><small><span>{t('Current plan','Offre actuelle')}</span> · {planDescription}</small></span>
                  <div className="ws-plan-actions">{planActions}</div>
                </div>}
                <h2>{t('Session','Session')}</h2>
                <div className="ws-config-row">
                  <span><strong>{t('Sign out of this device','Se déconnecter de cet appareil')}</strong>
                    <small>{t('Your work is saved first. Sync pauses until you sign in again.','Votre travail est d’abord enregistré. La synchronisation reprend à votre retour.')}</small>
                  </span>
                  <button className="sb" type="button" onClick={signOut}><LogOut size={16}/>{t('Sign out','Se déconnecter')}</button>
                </div>
              </>}
            </div>
            {plans&&!identity&&<aside className="ws-membership">
              <small><Layers2 size={16}/>{t('Current plan','Offre actuelle')}</small>
              <h2>{access}</h2>
              <p>{planDescription}</p>
              {planActions}
            </aside>}
          </div>
          {features.google && (localGoogle || features.teams) &&
            <GoogleAccount key={x.workspace} status={status} workspace={workspaceName} fr={fr} save={x.save} />}
          {plans && <>
          <div className="sx ws-title">
            <h2>{fr ? 'Comparer les offres' : 'Compare plans'}</h2>
          </div>
          <PlanList current={x.currentPlan} preview={x.previewPlan} status={status} />
          </>}
        </>
      )}
      {tab === 'Writing' && (
        <Suspense fallback={<p role="status">{fr ? 'Chargement…' : 'Loading…'}</p>}>
          <WritingSettings key={x.workspace} workspace={x.workspace} fr={fr} />
        </Suspense>
      )}
      {tab === 'Preferences' && (
        <div className="ws-preferences">
          <section className="ws-pane">
            <DisplayMode fr={fr} visual/>
            <InterfacePreferences fr={fr} language={x.accountLanguage}/>
            {region}
          </section>
          <section className="ws-pane">
            <Watermarks project={x.p} />
          </section>
          <section className="ws-pane">
          <h2>{fr ? 'Préférences du projet' : 'Project preferences'}</h2>
          {hosting && status.signedIn && currentRights.can('projects.read') && (
            <PreferenceSync workspace={x.workspace} prefs={prefs} username={username} fr={fr}
              apply={(next, name) => { onPrefs(next); saveProfile(name, avatar) }} />
          )}
          {row(
            t('Default layout','Disposition par défaut'),
            <select
              aria-label={t('Default layout','Disposition par défaut')}
              value={prefs.layout}
              onChange={(e) => update({ layout: e.target.value })}
            >
              <option value="grid">{t('Grid','Grille')}</option>
              <option value="list">{t('List','Liste')}</option>
            </select>,
          )}
          {row(
            t('Sort projects by','Trier les projets par'),
            <select
              aria-label={t('Default sort','Tri par défaut')}
              value={prefs.sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              {sorts.map((s,i) => (
                <option value={s} key={s}>{t(s,['Dernière modification','Plus anciens','Nom de A à Z','Nom de Z à A'][i])}</option>
              ))}
            </select>,
          )}
          {row(
            t('Ask before moving a project to trash','Confirmer le déplacement vers la corbeille'),
            <input
              aria-label={t('Confirm trash','Confirmer la suppression')}
              type="checkbox"
              checked={prefs.confirm}
              onChange={(e) => update({ confirm: e.target.checked })}
            />,
          )}
          {native && x.workspace===profileKeys.device && !status.signedIn &&
            <Suspense fallback={null}><DiagnosticSettings fr={fr} /></Suspense>}
          </section>
        </div>
      )}
      {publishing && tab === 'Publishing' && (
        <div className="ws-pane">
          <h2>{t('Social publishing','Publication sur les réseaux')}</h2>
          {link(Link2,t('Connected accounts','Comptes associés'),t('Social profiles for this workspace','Profils de cet espace'),connections,'publish.profiles')}
          {currentRights.can('jobs.write')&&link(Send,t('Publishing options','Options de publication'),t('Choose a channel and schedule a post','Choisir un canal et programmer une publication'),x.schedule,'action.workspace.publishing_options')}
          {link(CalendarDays,t('Open planner','Ouvrir le planning'),t('Review scheduled posts and reminders','Voir les publications programmées et les rappels'),()=>x.go('planner'))}
        </div>
      )}
      </div>}
      </div>
      {modal&&<IdentityDialog kind={modal} name={modal==='profile'?username:team} avatar={avatar}
        fr={fr} language={x.accountLanguage} close={()=>M(undefined)} save={(name,image,language)=>{
          const saved=modal==='profile'?saveProfile(name,image):saveTeam(name)
          if(modal==='profile'&&language&&language!==x.accountLanguage?.value)x.accountLanguage?.change(language)
          M(undefined)
          if(!saved)x.notify(t('Could not save to this device. Changes are temporary.','Enregistrement impossible. Les modifications sont temporaires.'))
        }}/>}
    </div>
  )
}
