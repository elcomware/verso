import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronRight,
  CircleUserRound,
  Cloud,
  Globe,
  Plus,
  Settings2,
  SwatchBook,
  Trash2,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import type { Status } from '../plans/Billing'
import { workspaceAccess, type Organisation } from '../accounts/workspaceAccess'
import { studioFetch } from '../../adapters/platform'
import { closeOtherReviews } from '../review/reviewPreviews'
import { Dialog } from '../../ui/UI'
import './organisationSwitch.css'

type Member = { email: string; role: string; pending?: boolean }
type Directory = { organisations: Organisation[]; members?: Member[]; created?: string }
const zones = Array.from(
  new Set([
    'Africa/Lome',
    'UTC',
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(Intl.supportedValuesOf?.('timeZone') || []),
  ]),
)

export function OrganisationSwitcher({
  status,
  save,
  close,
  fr,
  create = false,
  brand,
}: {
  create?: boolean
  brand?: () => void
  status: Status
  save: () => Promise<void>
  close: () => void
  fr: boolean
}) {
  const t = (en: string, french: string) => (fr ? french : en)
  const roles: Record<string, string> = {
    owner: t('Owner', 'Propriétaire'),
    editor: t('Editor', 'Éditeur'),
    reviewer: t('Reviewer', 'Relecteur'),
    'brand-manager': t('Brand manager', 'Responsable de marque'),
  }
  const local = status.localWorkspaces === true
  const personal = local ? 'personal' : status.accountId!
  const active = status.localOrganisation?.id ?? status.organisationId ?? personal
  const endpoint = local ? '/api/account/local-spaces' : '/api/account/organisations'
  const canCreate = local || status.workspace?.role === 'owner' || !!status.organisationId
  const [directory, list] = useState<Organisation[]>([])
  const [mode, view] = useState<'list' | 'create' | 'manage'>(create && canCreate ? 'create' : 'list')
  const [current, select] = useState<Organisation>()
  const [members, show] = useState<Member[]>([])
  const [name, rename] = useState('')
  const [locale, language] = useState(fr ? 'fr' : 'en')
  const [zone, region] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [email, address] = useState('')
  const [role, grant] = useState('editor')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [note, tell] = useState('')
  const [remove, confirm] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)
  const can = workspaceAccess(status)
  async function call(path = '', body?: Record<string, string>): Promise<Directory> {
    const res = await studioFetch(
      endpoint + path,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : { cache: 'no-store' },
    )
    if (!res.ok) {
      if (res.status === 409)
        throw Error(
          path === '/invite'
            ? t(
                'Use an existing Verso account that has not already been invited.',
                'Utilisez un compte Verso existant qui n’est pas déjà invité.',
              )
            : t('Choose a different organisation name.', 'Choisissez un autre nom.'),
        )
      if (local)
        throw Error(res.status === 400
          ? t('Check the name, language and time zone.', 'Vérifiez le nom, la langue et le fuseau horaire.')
          : t('Could not open this local workspace. Try again.', 'Impossible d’ouvrir cet espace local. Réessayez.'))
      if (res.status === 403)
        throw Error(
          t('Check your membership and refresh the list.', 'Vérifiez votre accès et actualisez la liste.'),
        )
      throw Error(
        t(
          'Connect to the account service to change workspaces.',
          'Connectez-vous au service de comptes pour changer d’espace.',
        ),
      )
    }
    return res.json()
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    tell('')
    try {
      await fn()
    } catch (e) {
      warn(e instanceof Error ? e.message : t('Try again.', 'Réessayez.'))
    } finally {
      wait(false)
    }
  }
  const refresh = async () => list((await call()).organisations)
  useEffect(() => {
    void run(refresh)
  }, [])
  // WebKit initially focuses the modal's close control. The directory request
  // temporarily disables the form, so focus the name only once it is usable.
  useEffect(() => {
    if (mode === 'create' && !busy && !error) nameInput.current?.focus()
  }, [mode, busy, error])
  function back() {
    view('list')
    select(undefined)
    show([])
    confirm('')
    address('')
    grant('editor')
    warn('')
    tell('')
  }
  async function enter(id: string, alreadySaved = false) {
    if (id === active) {
      close()
      return
    }
    if (!alreadySaved) await save()
    await call('/switch', { id })
    closeOtherReviews()
    history.replaceState(null, '', '#home')
    location.reload()
  }
  async function manage(o: Organisation) {
    if (!local) show((await call('/members/' + o.id)).members ?? [])
    select(o)
    rename(o.name)
    language(o.locale)
    region(o.zone)
    view('manage')
  }
  async function change(path: string, fields: Record<string, string>) {
    if (!current) return
    await call(path, { ...fields, id: current.id })
    await manage(current)
    address('')
    confirm('')
    tell(
      path === '/invite'
        ? t(
            'Invitation ready in their Verso workspace list.',
            'Invitation disponible dans la liste des espaces Verso.',
          )
        : t('Membership updated.', 'Accès mis à jour.'),
    )
  }
  function chooseRole(value: string, selectRole: (v: string) => void, label: string) {
    return (
      <select aria-label={label} value={value} onChange={(e) => selectRole(e.target.value)}>
        {Object.entries(roles)
          .filter(([k]) => k !== 'owner')
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
      </select>
    )
  }
  function entry(id: string, name: string, detail: string, org?: Organisation) {
    return (
      <div key={id} className={'org-entry' + (active === id ? ' chosen' : '')}>
        <button className="org-select" disabled={org?.pending} onClick={() => void run(() => enter(id))}>
          <i>{org ? <Building2 /> : <CircleUserRound />}</i>
          <span>
            <b>{name}</b>
            <small>{detail}</small>
          </span>
          {id === active ? <Check aria-label={t('Current', 'Actuel')} /> : !org?.pending && <ChevronRight />}
        </button>
        {org?.pending ? (
          <div className="org-actions">
            {['accept', 'decline'].map((op) => (
              <button
                className="sb"
                key={op}
                onClick={() => void run(async () => list((await call('/' + op, { id })).organisations))}
              >
                {op === 'accept' ? t('Accept', 'Accepter') : t('Decline', 'Refuser')}
              </button>
            ))}
          </div>
        ) : (
          org?.role === 'owner' && (
            <button
              className="sb org-options"
              aria-label={t('Manage ', 'Gérer ') + name}
              title={local ? t('Edit organisation', 'Modifier l’organisation') : t('Members and settings', 'Membres et paramètres')}
              onClick={() => void run(() => manage(org))}
            >
              <Settings2 />
            </button>
          )
        )}
      </div>
    )
  }
  const title =
    mode === 'list'
      ? t('Workspaces', 'Espaces de travail')
      : mode === 'create'
        ? t('New organisation', 'Nouvelle organisation')
        : (current?.name ?? '')
  return (
    <Dialog
      title={title}
      width={658}
      close={() => {
        if (!busy) close()
      }}
    >
      <fieldset disabled={busy} className="org-panel">
        {mode === 'list' ? (
          <>
            <p>
              {local ? t(
                'Each client has separate designs, media, branding and schedules on this device. Team invitations require a shared account.',
                'Chaque client garde ses créations, médias, marques et publications sur cet appareil. Les invitations nécessitent un compte partagé.',
              ) : t(
                'Choose where to work. Each workspace keeps its own designs, media, brand kits and posting queue.',
                'Chaque espace conserve ses créations, médias, kits de marque et publications.',
              )}
            </p>
            {entry(personal, t('Personal workspace', 'Espace personnel'),
              local ? status.localProfile?.email || t('On this device', 'Sur cet appareil') : status.email ?? '')}
            {brand && <button className="sb org-back" onClick={brand}>
              <SwatchBook />{t('Edit current brand kit', 'Modifier le kit de marque actif')}
            </button>}
            <div className="org-row">
              <h3>{t('Organisations & clients', 'Organisations et clients')}</h3>
              <button className="sb" onClick={() => void run(refresh)}>
                {t('Refresh', 'Actualiser')}
              </button>
            </div>
            {directory.map((o) =>
              entry(
                o.id,
                o.name,
                [
                  o.pending ? t('Invitation', 'Invitation') : '',
                  roles[o.role],
                  o.zone,
                  o.locale.toUpperCase(),
                ]
                  .filter(Boolean)
                  .join(' · '),
                o,
              ),
            )}
            {!directory.length && !busy && !error && (
              <p>{t('Add your first client or business here.', 'Ajoutez votre première entreprise ici.')}</p>
            )}
            <div className="org-actions">
              {canCreate && (
                <button
                  className="sb dark"
                  onClick={() => {
                    rename('')
                    language(fr ? 'fr' : 'en')
                    region(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
                    warn('')
                    view('create')
                  }}
                >
                  <Plus />
                  {t('Create organisation', 'Créer une organisation')}
                </button>
              )}
              {!local && can('projects.sync') && (
                <button
                  className="sb"
                  onClick={() =>
                    void run(async () => {
                      await save()
                      const res = await studioFetch('/api/project-sync', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: '{}',
                      })
                      if (!res.ok || (await res.json()).state !== 'synced')
                        throw Error(
                          t(
                            'Sync is pending. Check your connection.',
                            'Synchronisation en attente. Vérifiez votre connexion.',
                          ),
                        )
                      history.replaceState(null, '', '#projects')
                      location.reload()
                    })
                  }
                >
                  <Cloud />
                  {t('Sync now', 'Synchroniser')}
                </button>
              )}
            </div>
            {!local && can('projects.sync') && (
              <p>
                {t(
                  'Only projects with sync enabled are shared. Conflicting edits are kept as separate copies. Original video and audio are transferred separately.',
                  'Seuls les projets avec synchronisation activée sont partagés. Les versions en conflit sont conservées. Les originaux audio et vidéo sont transférés séparément.',
                )}
              </p>
            )}
          </>
        ) : (
          <>
            <button className="sb org-back" onClick={back}>
              <ArrowLeft />
              {t('All workspaces', 'Tous les espaces')}
            </button>
            <form
              className="org-form"
              onSubmit={(e) => {
                e.preventDefault()
                void run(async () => {
                  // A failed save must leave the person in the current workspace
                  // without creating a client that conflicts with the next retry.
                  if (!current) await save()
                  const v = await call(current ? '/update' : '/create', {
                    name: name.trim(),
                    locale,
                    zone,
                    ...(current ? { id: current.id } : {}),
                  })
                  list(v.organisations)
                  if (v.created) {
                    back()
                    await enter(v.created, true)
                  } else {
                    back()
                    window.dispatchEvent(new Event('studio:accesschange'))
                  }
                })
              }}
            >
              <label>
                {t('Organisation name', 'Nom de l’organisation')}
                <input
                  required
                  maxLength={80}
                  ref={nameInput}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <div className="org-fields">
                <label>
                  {t('Language', 'Langue')}
                  <select value={locale} onChange={(e) => language(e.target.value)}>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                  </select>
                </label>
                <label>
                  {t('Time zone', 'Fuseau horaire')}
                  <select value={zone} onChange={(e) => region(e.target.value)}>
                    {[...new Set([zone, ...zones])].map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </select>
                </label>
              </div>
              {!current && (
                <p>
                  <Globe />
                  {t(
                    'Start with an empty workspace. No personal files or social connections will be copied.',
                    'Le nouvel espace sera vide. Aucun fichier ou compte social personnel ne sera copié.',
                  )}
                </p>
              )}
              <button className="sb dark" disabled={!name.trim()}>
                {current ? t('Save settings', 'Enregistrer') : t('Create and open', 'Créer et ouvrir')}
              </button>
            </form>
            {current && !local && (
              <>
                <h3>
                  <Users />
                  {t('Members', 'Membres')} · {members.length}
                </h3>
                {members.map((m) => (
                  <div key={m.email} className="org-row member">
                    <span>
                      {m.email}
                      {m.pending && <small>{t('Invitation pending', 'Invitation en attente')}</small>}
                    </span>
                    {m.role === 'owner' ? (
                      <b>{roles.owner}</b>
                    ) : remove === m.email ? (
                      <div className="org-actions">
                        <button className="sb" onClick={() => confirm('')}>
                          {t('Cancel', 'Annuler')}
                        </button>
                        <button
                          className="sb"
                          onClick={() => void run(() => change('/remove', { email: m.email }))}
                        >
                          {t('Remove access', 'Retirer l’accès')}
                        </button>
                      </div>
                    ) : (
                      <div className="org-actions">
                        {chooseRole(
                          m.role,
                          (role) => void run(() => change('/role', { email: m.email, role })),
                          m.email,
                        )}
                        <button
                          className="sb"
                          aria-label={t('Remove ', 'Retirer ') + m.email}
                          onClick={() => confirm(m.email)}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                <form
                  className="org-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run(() => change('/invite', { email: email.trim(), role }))
                  }}
                >
                  <label>
                    {t('Verso account email', 'Adresse du compte Verso')}
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => address(e.target.value)}
                    />
                  </label>
                  <div className="org-actions">
                    {chooseRole(role, grant, t('Role', 'Rôle'))}
                    <button className="sb dark">
                      <UserRoundPlus />
                      {t('Invite', 'Inviter')}
                    </button>
                  </div>
                  <p>
                    {t(
                      'Invite an existing user. They accept in Workspaces. No email is sent. Removing access cannot recall copies saved offline.',
                      'Invitez un titulaire de compte existant. Il accepte dans Espaces de travail. Aucun courriel ne sera envoyé. Les copies hors ligne restent sur les appareils.',
                    )}
                  </p>
                </form>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {note && <p role="status">{note}</p>}
      </fieldset>
    </Dialog>
  )
}
