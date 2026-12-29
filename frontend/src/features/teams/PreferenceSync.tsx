import { profileKeys } from '../../adapters/profileKeys.ts'
import { features } from '../../app/release'
import { useEffect, useRef, useState } from 'react'
import { Cloud, RefreshCw } from 'lucide-react'
import { localNamespace, studioFetch } from '../../adapters/platform'
import { StudioHelp } from '../workspace/StudioHelp'
import './preferenceSync.css'

type Settings = {
  layout: string
  sort: string
  language: string
  zone: string
  samples: boolean
  confirm: boolean
}
type Fields = Settings & { displayName: string }
type Remote = Fields & { revision: number }
type Props = {
  workspace: string
  prefs: Settings
  username: string
  fr: boolean
  apply: (next: Settings, displayName: string) => void
}

// Never spread local profile objects into an upload. A future device-only
// setting cannot accidentally become part of a sync request.
function fields(p: Settings, displayName: string): Fields {
  return {
    layout: p.layout,
    sort: p.sort,
    language: p.language,
    zone: p.zone,
    samples: p.samples,
    confirm: p.confirm,
    displayName,
  }
}
const endpoint = '/api/account/preferences'
export function PreferenceSync({ workspace, prefs, username, fr, apply }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const [busy, setBusy] = useState(false)
  const [synced, tell] = useState('')
  const [error, warn] = useState('')
  const [remote, choose] = useState<Remote>()
  const key = workspace + '.preferenceRevision'
  // Another tab may sync while this view still has older values. Never
  // borrow its newer revision for a write from this tab.
  const [known, baseline] = useState(() => {
    try {
      return Number(localStorage.getItem(key))
    } catch {
      return 0
    }
  })
  const current = fields(prefs, username)
  const snapshot = JSON.stringify(current)
  const latest = useRef(snapshot)
  latest.current = snapshot
  const mounted = useRef(true)
  const lock = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  if (!features.teams || !workspace.startsWith(profileKeys.accountPrefix) || workspace !== localNamespace()) return null
  const names: Record<keyof Fields, string> = {
    layout: t('Layout', 'Disposition'),
    sort: t('Sort order', 'Tri'),
    language: t('Date language', 'Langue des dates'),
    zone: t('Date time zone', 'Fuseau des dates'),
    samples: t('Examples', 'Exemples'),
    confirm: t('Confirm trash', 'Confirmer la suppression'),
    displayName: t('Display name', 'Nom affiché'),
  }
  const label = (v: boolean | string) =>
    typeof v === 'boolean' ? (v ? t('On', 'Oui') : t('Off', 'Non')) : v || '—'
  function remember(record: Remote) {
    baseline(record.revision)
    try {
      localStorage.setItem(key, String(record.revision))
    } catch {
      /* Reconcile again on the next manual sync. */
    }
    choose(undefined)
    tell(JSON.stringify(fields(record, record.displayName)))
  }
  function check() {
    if (!mounted.current || workspace !== localNamespace() || snapshot !== latest.current)
      throw Error('changed')
  }
  async function request(revision?: number): Promise<Remote> {
    check()
    const response = await studioFetch(
      endpoint,
      revision === undefined
        ? { cache: 'no-store' }
        : {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ revision, ...current }),
          },
    )
    if (!response.ok && !(response.status === 409 && revision !== undefined)) throw Error('offline')
    const record: Remote = await response.json()
    check()
    if (!Number.isSafeInteger(record.revision) || record.revision < 0) throw Error('invalid')
    if (record.revision) {
      if (
        Object.keys(names).some((k) => typeof current[k as keyof Fields] !== typeof record[k as keyof Fields])
      )
        throw Error('invalid')
      // Time zone support can differ between the signing device and this one.
      try {
        new Intl.DateTimeFormat(record.language, { timeZone: record.zone })
      } catch {
        throw Error('zone')
      }
    }
    return record
  }
  async function sync(mode: 'check' | 'local' | 'remote') {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    warn('')
    tell('')
    try {
      let record = await request()
      const same = () =>
        record.revision > 0 && JSON.stringify(fields(record, record.displayName)) === snapshot
      if (same()) {
        remember(record)
        return
      }
      if (mode !== 'check' && record.revision !== remote?.revision) {
        choose(record.revision ? record : undefined)
        warn(
          t(
            'The other device changed again. Review the latest settings.',
            'Les réglages ont changé. Vérifiez les nouvelles valeurs.',
          ),
        )
        return
      }
      if (mode === 'remote') {
        check()
        const { displayName, ...next } = fields(record, record.displayName)
        apply(next, displayName)
        remember(record)
        return
      }
      if (mode === 'local' || !record.revision || known === record.revision) {
        record = await request(record.revision)
        if (same()) {
          remember(record)
          return
        }
        if (!record.revision) throw Error('changed')
      }
      choose(record)
    } catch (e) {
      if (!mounted.current) return
      const kind = e instanceof Error ? e.message : ''
      warn(
        kind === 'changed'
          ? t('Local settings changed. Check again.', 'Les réglages locaux ont changé. Vérifiez à nouveau.')
          : kind === 'zone'
            ? t(
                'This device does not support the saved time zone.',
                'Cet appareil ne reconnaît pas le fuseau enregistré.',
              )
            : t(
                'Could not sync. Local settings are unchanged. Check your connection and try again.',
                'Synchronisation impossible. Vos réglages locaux sont conservés. Vérifiez la connexion puis réessayez.',
              ),
      )
    } finally {
      lock.current = false
      if (mounted.current) setBusy(false)
    }
  }
  return (
    <section className="preference-sync" aria-busy={busy}>
      <div>
        <div className="sx">
          <h3>
            <Cloud size={17} />
            {t('Across my devices', 'Sur mes appareils')}
          </h3>
          <StudioHelp fr={fr} icon={Cloud} tone="blue"
            title={t('Which preferences sync?', 'Quelles préférences sont synchronisées ?')}
            footer={t(
              'Your avatar and app appearance stay on this device. Drive backups are separate.',
              'Votre avatar et l’apparence de l’application restent sur cet appareil. Les sauvegardes Drive sont indépendantes.',
            )}>
            {t(
              'Sync preferences saves your display name, layout, sort order, date language, time zone, example visibility and trash confirmation to your Verso account.',
              'La synchronisation enregistre dans votre compte Verso le nom affiché, la disposition, le tri, la langue des dates, le fuseau horaire, l’affichage des exemples et la confirmation de mise à la corbeille.',
            )}
            <br /><br />
            {t(
              'On another device, open this workspace and choose Sync preferences. If the settings differ, compare the two versions and choose which to keep.',
              'Sur un autre appareil, ouvrez cet espace et choisissez « Synchroniser les préférences ». Si les réglages diffèrent, comparez les deux versions et choisissez celle à conserver.',
            )}
          </StudioHelp>
        </div>
        <button className="sb" disabled={busy} onClick={() => void sync('check')}>
          <RefreshCw size={16} />
          {t('Sync preferences', 'Synchroniser les préférences')}
        </button>
      </div>
      <p>
        {t(
          'Sync your display name and project preferences for this workspace only. Projects, media and scheduled posts stay separate.',
          'Synchronisez le nom affiché et les préférences de cet espace uniquement. Projets, médias et publications programmées restent séparés.',
        )}
      </p>
      {remote && (
        <>
          <strong>{t('Choose the settings to keep', 'Choisissez les réglages à conserver')}</strong>
          <table>
            <thead>
              <tr>
                <th>{t('Setting', 'Option')}</th>
                <th>{t('This device', 'Cet appareil')}</th>
                <th>{t('Synced', 'En ligne')}</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(names) as (keyof Fields)[])
                .filter((k) => current[k] !== remote[k])
                .map((k) => (
                  <tr key={k}>
                    <th scope="row">{names[k]}</th>
                    <td>{label(current[k])}</td>
                    <td>{label(remote[k])}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <div>
            <button className="sb" disabled={busy} onClick={() => void sync('local')}>
              {t('Keep this device’s settings', 'Garder les réglages locaux')}
            </button>
            <button className="sb dark" disabled={busy} onClick={() => void sync('remote')}>
              {t('Use synced settings', 'Utiliser les réglages en ligne')}
            </button>
          </div>
        </>
      )}
      {synced === snapshot && (
        <p role="status">
          {t('Preferences synced for this workspace.', 'Préférences synchronisées pour cet espace.')}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
