import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  MonitorSmartphone,
  Search,
  UserRound,
  UsersRound,
  Link2,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { Network } from '../../ui/UI'
import { StudioHelp } from '../workspace/StudioHelp'
import { desktop, openDesktopURL, native, studioFetch } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import './connectedAccounts.css'

export type Target = { id: string; channel: string; name: string; handle: string; kind: string }
type Connection = {
  account: string
  subject: string
  role: string
  permissions: string[]
  expiresAt: string
}
export type SocialNetwork = {
  id: string
  name: string
  connected: boolean
  account: string
  accounts?: Connection[]
}

export function identityAvailable(network: SocialNetwork, account?: string) {
  return (
    !!account &&
    network.connected &&
    (network.account === account || network.accounts?.some((c) => c.account === account))
  )
}

const hosted = ['linkedin', 'facebook', 'bluesky', 'mastodon']
const kinds: Record<string, string[]> = {
  facebook: ['page'],
  linkedin: ['organisation', 'profile'],
  youtube: ['channel'],
  pinterest: ['board'],
}
const labels: Record<string, string[]> = {
  page: ['Page', 'Page'],
  organisation: ['Organisation', 'Organisation'],
  profile: ['Profile', 'Profil'],
  channel: ['Channel', 'Chaîne'],
  board: ['Board', 'Tableau'],
}
const profilesURL = '/api/channels/profiles'

// Build public links only from a saved, unambiguous profile name. Never
// navigate to an arbitrary address in a customer-entered identifier.
function ProfileLink({ profile, fr }: { profile: Target; fr: boolean }) {
  const { channel, handle, kind } = profile
  const slug = handle.replace(/^@/, '')
  const url = channel === 'linkedin' && /^[a-z0-9][a-z0-9-]{1,99}$/i.test(slug)
    ? 'https://www.linkedin.com/' + (kind === 'organisation' ? 'company/' : 'in/') + slug + '/'
    : channel === 'bluesky' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(slug)
      ? 'https://bsky.app/profile/' + slug
      : ''
  if (!url) return <>{handle}</>
  const content = <><Network id={channel} member handle={handle} decorative />{handle}</>
  if (native && !desktop) return <span>{content}</span>
  return (
    <a className="sc-public" href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
      aria-label={(fr ? 'Ouvrir le profil de ' : 'Open profile for ') + handle}
      onClick={event => {
        if (!desktop) return
        event.preventDefault()
        void openDesktopURL(url).catch(() => {
          window.prompt(fr ? 'Copiez cette adresse dans votre navigateur' : 'Copy this address into your browser', url)
        })
      }}>
      {content}<ExternalLink aria-hidden size={13} />
    </a>
  )
}

export async function accountList() {
  const [networks, profiles] = await Promise.all([
    studioFetch('/api/channels', { cache: 'no-store' }),
    studioFetch(profilesURL, { cache: 'no-store' }),
  ])
  if (!networks.ok || !profiles.ok)
    throw Error('Accounts are unavailable. Reopen this workspace and try again.')
  const channels: SocialNetwork[] = await networks.json()
  const targets: Target[] = await profiles.json()
  if (!Array.isArray(channels) || !channels.length || !Array.isArray(targets))
    throw Error('No destinations are available.')
  return { channels, targets }
}

export function ConnectedAccounts({
  initialChannel='linkedin',
  close,
  fr = false,
  workspace,
}: {
  close: () => void
  fr?: boolean
  workspace?: string
  initialChannel?:string
}) {
  const { can, enabled, requireAccess } = usePolicy()
  const manage = can('channels.manage')
  const t = (en: string, french: string) => (fr ? french : en)
  const ref = useRef<HTMLDialogElement>(null)
  const [channels, networks] = useState<SocialNetwork[]>([])
  const [profiles, list] = useState<Target[]>([])
  const [selected, select] = useState(initialChannel)
  const [query, search] = useState('')
  const info = useRef<HTMLDivElement>(null)
  const [kind, change] = useState(kinds[initialChannel]?.[0]??'profile')
  const [name, rename] = useState('')
  const [handle, edit] = useState('')
  const [add, form] = useState(false)
  const [remove, confirm] = useState('')
  const [disconnecting, askDisconnect] = useState<Connection>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [message, status] = useState('')
  const current = channels.find((c) => c.id === selected)
  const local = profiles.filter(p => p.channel === selected)
  const term = query.trim().toLocaleLowerCase()
  const match = (n: SocialNetwork) => !term || n.name.toLocaleLowerCase().includes(term) ||
    profiles.some(p => p.channel === n.id && (p.name+' '+p.handle).toLocaleLowerCase().includes(term))
  const networkKey = 'network.' + selected
  const profileRules = ['publish.profiles','publish.manual',networkKey,'action.planner.add_profile','action.planner.public_handle_or_id']
  const permission = profileRules.find(key=>!enabled(key)) ?? 'action.planner.add_profile'
  async function reload() {
    try {
      const { channels, targets } = await accountList()
      networks(channels)
      list(targets)
    } catch {
      fail(
        t(
          'Could not load accounts. Reopen this workspace.',
          'Impossible de charger les comptes. Rouvrez cet espace.',
        ),
      )
    }
  }
  useEffect(() => {
    const element = ref.current!
    element.showModal()
    void reload()
    return () => element.close()
  }, [])
  function choose(id: string) {
    info.current?.scrollTo(0,0)
    select(id)
    change(kinds[id]?.[0] ?? 'profile')
    edit('')
    rename('')
    confirm('')
    askDisconnect(undefined)
    form(false)
    fail('')
    status('')
  }
  async function disconnect(connection: Connection) {
    if (busy || !manage || disconnecting !== connection) return
    wait(true)
    fail('')
    status('')
    const { account, subject, expiresAt } = connection
    try {
      const response = await studioFetch('/api/channels/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: selected, account, subject, expiresAt }),
      })
      if (!response.ok) throw Error()
      const result = await response.json()
      if (result.status !== 'disconnected' || !Number.isSafeInteger(result.held)) throw Error()
      status(t(
        `${account} disconnected here. Posts put on hold · ${result.held}`,
        `${account} déconnecté ici. Publications suspendues · ${result.held}`,
      ))
      window.dispatchEvent(new Event('studio:queuechange'))
    } catch {
      fail(t('Check the current connection and try again.', 'Vérifiez la connexion actuelle et réessayez.'))
    } finally {
      askDisconnect(undefined)
      await reload()
      wait(false)
    }
  }
  async function store(event?: FormEvent) {
    event?.preventDefault()
    if (busy || !manage) return
    if (event && !profileRules.every(key=>requireAccess(key))) return
    const target = event ? '' : remove
    if (!event && !target) return
    wait(true)
    fail('')
    status('')
    try {
      const res = await studioFetch(
        target ? profilesURL + '/' + encodeURIComponent(target) : profilesURL,
        target
          ? { method: 'DELETE' }
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ channel: selected, kind, name: name.trim(), handle: handle.trim() }),
            },
      )
      if (!res.ok) throw Error()
      const saved = await res.json()
      if (
        target
          ? saved.status !== 'removed'
          : !(saved.id && saved.channel === selected && saved.handle === handle.trim())
      )
        throw Error()
      choose(selected)
      status(
        target
          ? t(
              'Profile removed. Its pending posts are on hold.',
              'Profil retiré. Ses publications en attente sont suspendues.',
            )
          : t(
              'Saved for manual posting on this device.',
              'Enregistré pour publication manuelle sur cet appareil.',
            ),
      )
      await reload()
      window.dispatchEvent(new Event('studio:queuechange'))
    } catch {
      fail(
        t(
          'Could not save this change. Check the public identifier, duplicates and your permissions.',
          'Vérifiez l’identifiant public, les doublons et vos autorisations.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  const networkRows = (automatic: boolean) =>
    channels
      .filter((n) => hosted.includes(n.id) === automatic)
      .sort((a, b) => (automatic ? hosted.indexOf(a.id) - hosted.indexOf(b.id) : 0))
      .map((n) => {
        const count = profiles.filter((p) => p.channel === n.id).length
        return (
          <button
            key={n.id}
            type="button"
            disabled={busy}
            data-filtered={!match(n)}
            aria-label={n.name}
            className="sc-network"
            onClick={() => choose(n.id)}
            aria-pressed={selected === n.id}
          >
            <Network id={n.id} size={22} member={count > 0} decorative />
            <b>{n.name}</b>
            {count > 0 && <span className="sc-count">{count}</span>}
            {!enabled('network.'+n.id)
              ? <LockKeyhole className="sc-restricted" aria-label={t('Plan required','Offre requise')} size={14}/>
              : n.connected && <CheckCircle2 className="sc-linked" aria-label={t('Connected','Connecté')} size={15} />}
            <ChevronRight size={15} />
          </button>
        )
      })
  return createPortal(
    <dialog
      className="social-accounts"
      ref={ref}
      lang={fr ? 'fr' : 'en'}
      aria-labelledby="sc-heading"
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!busy) close()
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === ref.current && !busy) close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="sc-frame">
        <header>
          <span className="sc-brand"><Link2 size={21} /></span>
          <div>
            <h2 id="sc-heading">{t('Connected accounts', 'Comptes associés')}</h2>
            <small>
              {workspace || t('Current workspace', 'Espace actuel')}
            </small>
          </div>
          <small className="sc-device"><MonitorSmartphone size={15}/>{t('This device','Cet appareil')}</small>
          <button
            disabled={busy}
            type="button"
            aria-label={t('Close accounts', 'Fermer les comptes')}
            onClick={close}
          >
            <X size={19} />
          </button>
        </header>
        <div className="sc-body">
          <nav aria-label={t('Networks', 'Réseaux')}>
            <div className="sc-search">
              <Search size={15}/>
              <input type="search" value={query} aria-label={t('Search networks and profiles','Rechercher des réseaux et profils')}
                placeholder={t('Find a network or profile','Réseau ou profil')} onChange={event=>search(event.target.value)}
                onKeyDown={event=>{
                  if(event.key==='Escape' && query){event.preventDefault();search('')}
                  if(event.key==='Enter' && term && !busy){
                    const result = event.currentTarget.closest('nav')?.querySelector<HTMLButtonElement>('button[data-filtered=false]')
                    result?.click()
                    result?.focus()
                  }
                }}/>
            </div>
            <section><h3>{t('Publishing accounts', 'Comptes de publication')}</h3>
              {networkRows(true)}
            </section>
            <section><h3>{t('Finish in the app', 'Finaliser dans l’application')}</h3>
              {networkRows(false)}
            </section>
            {term && !channels.some(match) && <p className="sc-empty-search" role="status">{t('No matches','Aucun résultat')}</p>}
          </nav>
          <div className="sc-info" ref={info}>
            {error && (
              <p className="sc-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="sc-callout" role="status">
                {message}
              </p>
            )}
            {current && (
              <>
                <div className="sc-heading">
                  <Network id={current.id} size={42} member={!!local.length} decorative />
                  <h2>{current.name}</h2>
                  <span className="sc-method" data-ready={current.connected && enabled(networkKey)}>
                    {!enabled(networkKey) ? <><LockKeyhole size={13}/>{t('Plan required','Offre requise')}</> :
                      current.connected ? <><CheckCircle2 size={14}/>{t('Connected','Connecté')}</> :
                      t('Manual posting','Envoi manuel')}
                  </span>
                </div>
                {!!current.accounts?.length && (
                  <>
                    <h3>
                      <ShieldCheck size={17} /> {t('Approved on host', 'Approuvé sur le serveur')}
                    </h3>
                    {current.accounts.map((a) => (
                      <details key={a.account}>
                        <summary>{a.account}</summary>
                        <p>
                          {a.role} · {a.subject}
                        </p>
                        <small>{a.permissions.join(' · ')}</small>
                        <p>
                          {t('Expires', 'Expiration')} ·{' '}
                          {new Date(a.expiresAt).toLocaleString(fr ? 'fr' : 'en')}
                        </p>
                        <small>
                          {t(
                            'Your host administrator controls this grant.',
                            'Votre administrateur gère cet accès.',
                          )}
                        </small>
                        {manage && (disconnecting === a ? (
                          <div className="sc-confirm">
                            <p>{t(
                              'Hold pending posts for this account in this workspace. A post already being sent may still appear. Remove access on the network separately.',
                              'Suspendre les publications en attente de ce compte dans cet espace. Un envoi en cours peut aboutir. Retirez aussi l’accès sur le réseau.',
                            )}</p>
                            <div className="sc-title">
                              <button type="button" disabled={busy} onClick={() => askDisconnect(undefined)}>
                                {t('Cancel', 'Annuler')}
                              </button>
                              <button type="button" disabled={busy} className="sc-red" onClick={() => void disconnect(a)}>
                                {t('Confirm disconnection', 'Confirmer la déconnexion')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" disabled={busy} className="sc-red" onClick={() => {
                            confirm('')
                            form(false)
                            askDisconnect(a)
                          }}>
                            {t('Disconnect here', 'Déconnecter ici')}
                          </button>
                        ))}
                      </details>
                    ))}
                  </>
                )}
                {hosted.includes(selected) && !current.connected && (
                  <p className="sc-lock">
                    <LockKeyhole size={16} />
                    {t(
                      'Automatic publishing is off. Ask your administrator to connect this network.',
                      'Publication automatique désactivée. Demandez à votre administrateur de connecter ce réseau.',
                    )}
                  </p>
                )}
                <div className="sc-title sc-profiles">
                  <div className="sc-title">
                    <h3>{t('Manual profiles', 'Profils manuels')}{!!local.length && <span className="sc-count">{local.length}</span>}</h3>
                    <StudioHelp
                      fr={fr}
                      title={t('How manual profiles work', 'Utiliser les profils manuels')}
                      icon={Link2}
                      tone="green"
                      footer={t(
                        'Profiles and reminders stay in this workspace.',
                        'Les profils et les rappels restent dans cet espace.',
                      )}
                    >
                      {t(
                        'Save a public handle for each account you manage. Choose the right profile when scheduling a reminder. When it is due, check the account in the social app before you share the post.',
                        'Enregistrez l’identifiant public de chaque compte que vous gérez. Choisissez le bon profil pour chaque rappel. À l’heure prévue, vérifiez le compte dans l’application du réseau avant de publier.',
                      )}
                    </StudioHelp>
                  </div>
                  {manage && !add && (
                    <button data-access={permission}
                      type="button"
                      disabled={busy}
                      className="sc-dark"
                      onClick={() => {
                        form(true)
                        askDisconnect(undefined)
                        confirm('')
                        status('')
                      }}
                    >
                      <Plus size={16} />
                      {t('Add profile', 'Ajouter un profil')}
                    </button>
                  )}
                </div>
                {!add && !local.length ? (
                  <div className="sc-blank">
                    <div className="sc-stack" aria-hidden="true">
                      <span><UserRound size={21}/></span>
                    </div>
                    <strong>{t('No saved profiles yet','Aucun profil enregistré')}</strong>
                    <p>{t('Save a public handle to choose the right account when you schedule a post. You’ll publish it in the social app.',
                      'Enregistrez un identifiant public pour choisir le bon compte lors de la planification. Vous publierez dans l’application du réseau.')}</p>
                  </div>
                ) : <p className="sc-explain">{t(
                  'Publish in the social app. Verso only saves your public profile details.',
                  'Publiez dans l’application du réseau. Verso ne conserve que votre profil public.',
                )}</p>}
                {add && (
                  <form onSubmit={store}>
                    <fieldset disabled={busy}>
                      <label>
                        {t('Account type', 'Type de compte')}
                        <select value={kind} onChange={(e) => change(e.target.value)}>
                          {(kinds[selected] || ['profile']).map((k) => (
                            <option value={k} key={k}>
                              {labels[k][Number(fr)]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t('Display name', 'Nom affiché')}
                        <input
                          value={name}
                          required
                          autoFocus
                          maxLength={80}
                          onChange={(e) => rename(e.target.value)}
                        />
                      </label>
                      <label>
                        {t('Public handle or ID', 'Identifiant public')}
                        <input data-access="action.planner.public_handle_or_id"
                          value={handle}
                          autoComplete="off"
                          required
                          maxLength={150}
                          placeholder={selected === 'facebook' ? '123456789' : '@atelier'}
                          onChange={(e) => edit(e.target.value)}
                        />
                      </label>
                      <small>
                        {t(
                          'Use a public identifier only. Never enter a password, token or URL.',
                          'Identifiant public uniquement. Ne saisissez aucun mot de passe, jeton ou lien.',
                        )}
                      </small>
                      <div className="sc-title">
                        <button type="button" onClick={() => choose(selected)}>
                          {t('Cancel', 'Annuler')}
                        </button>
                        <button type="submit" disabled={!name.trim() || !handle.trim()} className="sc-dark">
                          {t('Save profile', 'Enregistrer le profil')}
                        </button>
                      </div>
                    </fieldset>
                  </form>
                )}
                {local.map((p) => (
                    <div className="sc-profile" key={p.id}>
                      <div className="sc-title sc-person">
                        <span className="sc-avatar" aria-hidden="true">{p.kind==='organisation'?<UsersRound size={18}/>:<UserRound size={18}/>}</span>
                        <div>
                          <b>{p.name}</b>
                          <small>
                            {labels[p.kind]?.[Number(fr)]} ·{' '}
                            <ProfileLink profile={p} fr={fr} />
                          </small>
                        </div>
                        {manage && (
                          <button
                            disabled={busy}
                            type="button"
                            aria-label={t('Remove ', 'Retirer ') + p.handle}
                            onClick={() => {
                              form(false)
                              askDisconnect(undefined)
                              confirm(p.id)
                            }}
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                      </div>
                      {remove === p.id && (
                        <>
                          <p className="sc-lock">
                            <AlertCircle size={16} />
                            {t(
                              'Removing this profile puts all of its pending posts on hold. Previous records stay intact.',
                              'Le retrait suspend tous les envois en attente de ce profil. L’historique est conservé.',
                            )}
                          </p>
                          <div className="sc-title">
                            <button type="button" disabled={busy} onClick={() => confirm('')}>
                              {t('Keep', 'Conserver')}
                            </button>
                            <button
                              className="sc-red"
                              disabled={busy}
                              type="button"
                              onClick={() => void store()}
                            >
                              {t('Confirm removal', 'Confirmer le retrait')}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                {!manage && (
                  <p>
                    <CircleHelp size={15} />{' '}
                    {t(
                      'Ask a workspace owner to manage profiles.',
                      'Seul le propriétaire peut gérer les profils.',
                    )}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
