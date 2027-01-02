import { useEffect, useState, type ReactNode } from 'react'
import { PackageOpen, PackagePlus, Search } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import type { Installed } from '../../ports/creative'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { PackContents } from '../media/PackContents'
import { StarterButtons } from '../media/InstalledStarters'
import { PackUsage } from './PackUsage'
import './packHub.css'

export type PackTab = 'discover' | 'installed' | 'updates'
type Props = {
  workspace: string
  privateWorkspace?: string
  tab: PackTab
  select: (tab: PackTab) => void
  pick: (expected?: Installed) => void
  useStarter: (file: File, restricted: boolean) => void
  children: ReactNode
}
export function PackHub(props: Props) {
  const { tab, select, pick, children } = props
  const policy = usePolicy()
  const t = (en: string, fr: string) => (policy.fr ? fr : en)
  const tabs = {
    discover: t('Discover', 'Découvrir'),
    installed: t('Installed packs', 'Packs installés'),
    updates: t('Updates', 'Mises à jour'),
  }
  return (
    <section className="pack-hub">
      <header>
        <h1>{t('Pack store', 'Boutique')}</h1>
        {policy.can('assets.write') && (
          <button className="sb" onClick={() => pick()}>
            <PackagePlus size={17} />
            {t('Install from file', 'Installer un fichier')}
          </button>
        )}
      </header>
      <nav aria-label={t('Collections', 'Collections')}>
        {(Object.keys(tabs) as PackTab[]).map((key) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              if (key === 'discover' || policy.requireAccess('packs')) select(key)
            }}
          >
            {tabs[key]}
          </button>
        ))}
      </nav>
      <div hidden={tab !== 'discover'}>{children}</div>
      {tab !== 'discover' &&
        (policy.enabled('packs') && policy.can('assets.read') ? (
          <InstalledList {...props} />
        ) : (
          <p>{t('Library access required.', 'Accès à la bibliothèque requis.')}</p>
        ))}
    </section>
  )
}
type Review = { action: 'remove' | 'restore' | 'inspect'; pack: Installed; bytes?: number }
function InstalledList({ workspace, privateWorkspace, tab, pick, useStarter }: Props) {
  const policy = usePolicy(),
    { fr } = policy
  const write = policy.can('assets.write')
  const begin = useOperation(workspace, privateWorkspace, tab, policy.plan, write)
  const [packs, setPacks] = useState<Installed[]>()
  const [sizes, setSizes] = useState<Map<string,number>>()
  useEffect(() => {
    let current = true
    setSizes(undefined)
    if (packs?.length) void creativeLibrary(workspace).packSizes()
      .then(bytes => { if (current) setSizes(bytes) })
      .catch(() => { /* Show an unknown size without hiding the catalogue. */ })
    return () => { current = false }
  }, [packs,workspace])
  const [query, search] = useState('')
  const [filter, choose] = useState('')
  const [review, show] = useState<Review>()
  const [error, warn] = useState(false)
  const [busy, wait] = useState(false)
  const t = (en: string, french: string) => (fr ? french : en)
  async function run(
    task: (library: ReturnType<typeof creativeLibrary>, guard: () => void) => Promise<void>,
  ) {
    const guard = begin()
    warn(false)
    wait(true)
    try {
      await task(creativeLibrary(workspace, guard), guard)
    } catch {
      try {
        guard()
        warn(true)
      } catch {
        return
      }
    } finally {
      try {
        guard()
        wait(false)
      } catch {
        /* obsolete operation */
      }
    }
  }
  const refresh = () =>
    run(async (lib, guard) => {
      const rows = await lib.list()
      guard()
      setPacks(rows)
    })
  useEffect(() => {
    show(undefined)
    setPacks(undefined)
    void refresh()
  }, [workspace, privateWorkspace, tab, policy.plan, write])
  function inspect(pack: Installed) {
    show({ action: 'inspect', pack })
    void run(async (lib, guard) => {
      const { blobs } = await lib.open(pack)
      guard()
      show({ action: 'inspect', pack, bytes: [...blobs.values()].reduce((n, b) => n + b.size, 0) })
    })
  }
  function close() {
    begin()
    show(undefined)
    warn(false)
    wait(false)
  }
  function confirm({ action, pack }: Review) {
    if (busy || !write || !policy.requireAccess('packs')) return
    void run(async (lib, guard) => {
      if (action === 'remove') await lib.remove(pack.manifest.id, pack.manifest.version)
      else if (action === 'restore') await lib.rollback(pack)
      guard()
      show(undefined)
      setPacks(undefined)
      const rows = await lib.list()
      guard()
      setPacks(rows)
    })
  }
  const rows = packs?.filter(
    ({ manifest: m, assets }) =>
      (!filter || (filter === 'starters' ? m.starters?.length : assets.length)) &&
      [
        m.source,
        m.id,
        m.license,
        ...(m.starters ?? []).map((s) => s.name),
        ...assets.flatMap(({ meta: a }) => [a.names.en, a.names.fr, ...a.keywords.en, ...a.keywords.fr]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const failure = (
    <p role="alert">
      {t(
        'Could not verify the pack. Check storage and the current version.',
        'Vérification impossible. Vérifiez le stockage et la version actuelle.',
      )}
    </p>
  )
  const counts = ({ manifest: m, assets }: Installed) =>
    assets.length +
    (assets.length === 1 ? t(' asset · ', ' ressource · ') : t(' assets · ', ' ressources · ')) +
    (m.starters?.length ?? 0) +
    (m.starters?.length === 1 ? t(' starter', ' modèle') : t(' starters', ' modèles'))
  const active = review?.pack.manifest
  const size = (bytes?:number) => {
    if (bytes===undefined) return '—'
    const unit = bytes < 1024 ? 0 : bytes < 1048576 ? 1 : 2
    return (bytes/1024**unit).toLocaleString(fr?'fr':'en',{maximumFractionDigits:1})+' '+(fr?['o','Kio','Mio']:['B','KiB','MiB'])[unit]
  }
  return (
    <>
      {tab === 'updates' && (
        <p>
          {t(
            'Choose a newer .versopack for the same collection. The previous version remains available for restore.',
            'Choisissez un .versopack plus récent de la même collection. La version précédente reste disponible.',
          )}
        </p>
      )}
      <div className="pack-find">
        <label>
          <Search size={17} />
          <input
            type="search"
            aria-label={t('Search installed packs', 'Rechercher les packs installés')}
            placeholder={t('Search installed packs', 'Rechercher les packs installés')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label={t('Pack types', 'Types de packs')}
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{t('All types', 'Tous les types')}</option>
          <option value="assets">{t('Assets', 'Ressources')}</option>
          <option value="starters">{t('Starters', 'Modèles')}</option>
        </select>
        <small aria-live="polite">
          {rows&&packs&&(query.trim()||filter ? t(
            rows.length+' of '+packs.length+' installed '+(packs.length===1?'pack':'packs'),
            rows.length+' sur '+packs.length+' '+(packs.length===1?'pack installé':'packs installés'))
            :rows.length===1?t('1 pack on this device','1 pack sur cet appareil'):rows.length+t(' packs on this device',' packs sur cet appareil'))}
        </small>
      </div>
      {error && !review && (
        <>
          {failure}
          <button className="sb" onClick={refresh}>
            {t('Retry', 'Réessayer')}
          </button>
        </>
      )}
      {!rows && busy && <progress />}
      {rows?.length === 0 && (
        <p>
          {query || filter
            ? t('No matches', 'Aucun résultat')
            : t('No packs installed yet.', 'Aucun pack installé.')}
        </p>
      )}
      {rows?.map((pack) => {
        const { manifest: m, previous } = pack
        const image = pack.assets.find((a) => a.preview)?.preview
        const recipe = pack.assets.find(a=>a.recipe?.ink && a.recipe?.paper)?.recipe
        return (
          <article key={m.id} className="pack-row">
            <button onClick={() => inspect(pack)}>
              {image ? <img alt="" src={image} /> : recipe ?
                <span aria-hidden="true" className="pack-palette">
                  {[recipe.ink,recipe.paper,recipe.accent].map((color,i)=><i key={i} style={{backgroundColor:color}}/>)}
                </span> : <PackageOpen />}
              <span>
                <strong>{m.source}</strong>
                <small>{counts(pack)}</small>
              </span>
            </button>
            <span className="pack-version">
              <span>Version {m.version}</span>
              {previous&&<small>{t('Previous v','Précédente v')+previous.manifest.version+' '+t('retained','conservée')}</small>}
            </span>
            <small title={t('Files in this version','Fichiers de cette version')}>{size(sizes?.get(m.id+'@'+m.version))}</small>
            <small className="pack-status">{t('Installed','Installé')}</small>
            {write && (
              <div>
                <button className="sb" onClick={() => pick(pack)}>
                  {t('Update', 'Mettre à jour')}
                </button>
                {previous && (
                  <button className="sb" onClick={() => show({ action: 'restore', pack })}>
                    {t('Restore', 'Rétablir')} v{previous.manifest.version}
                  </button>
                )}
                {tab === 'installed' && (
                  <button className="sb" onClick={() => show({ action: 'remove', pack })}>
                    {t('Remove', 'Retirer')}
                  </button>
                )}
              </div>
            )}
          </article>
        )
      })}
      {review && active && (
        <Dialog
          title={
            review.action === 'inspect'
              ? t('Pack preview', 'Aperçu du pack')
              : review.action === 'remove'
                ? t('Remove ', 'Retirer ') + active.source + ' ?'
                : t('Restore previous version?', 'Rétablir la version précédente ?')
          }
          width={review.action === 'inspect' ? 700 : 490}
          closeLabel={t('Close', 'Fermer')}
          close={busy && review.action !== 'inspect' ? () => {} : close}
        >
          <div className="file-review pack-review">
            <strong className="file-note">
              <PackageOpen />
              {active.source} · v{active.version} · {size(sizes?.get(active.id+'@'+active.version))}
            </strong>
            <span>
              {counts(review.pack)} · {active.license}
            </span>
            {review.action === 'inspect' ? (
              <>
                {review.pack.previous&&<small>{t('Previous v','Précédente v')+review.pack.previous.manifest.version+' '+t('retained','conservée')}</small>}
                <small>
                  {active.privateWorkspace
                    ? t('Private workspace', 'Espace privé')
                    : t('On this device', 'Sur cet appareil')}{' '}
                  · {active.id}
                </small>
                {review.bytes !== undefined && (
                  <p>
                    {t('Verified files', 'Fichiers vérifiés')} ·{' '}
                    {review.bytes.toLocaleString(fr ? 'fr' : 'en')} {t('bytes', 'octets')}
                  </p>
                )}
                {review.pack.assets.some(a=>a.preview) &&
                  <div className="pack-samples">{review.pack.assets.filter(a=>a.preview).slice(0,3)
                    .map(a=><img key={a.meta.id} src={a.preview} alt={a.meta.names[fr?'fr':'en']}/>)}</div>}
                <PackContents pack={review.pack} fr={fr} />
                <StarterButtons
                  {...{ workspace, privateWorkspace, fr, pack: review.pack, useStarter }}
                />
              </>
            ) : review.action === 'remove' ? (
              <>
              <PackUsage pack={review.pack} workspace={workspace}/>
              <p>
                {t(
                  'Only the library entry will be removed. Saved projects and all original files stay on this device, including files used by other packs.',
                  'Seule l’entrée de bibliothèque sera retirée. Les projets et tous les fichiers d’origine restent sur cet appareil, y compris les fichiers partagés.',
                )}
              </p>
              </>
            ) : (
              <p>
                {t('Replace this version with', 'Remplacer cette version par')} v
                {review.pack.previous?.manifest.version}.{' '}
                {t('Saved projects keep their files.', 'Les projets conservent leurs fichiers.')}
              </p>
            )}
            {error && failure}
            {busy && <progress />}
            <footer>
              <button className="sb" disabled={busy && review.action !== 'inspect'} onClick={close}>
                {review.action === 'inspect'
                  ? t('Close preview', 'Fermer l’aperçu')
                  : t('Cancel', 'Annuler')}
              </button>
              {review.action !== 'inspect' && (
                <button
                  className={'sb ' + (review.action === 'remove' ? 'pack-danger' : 'dark')}
                  disabled={busy || !write}
                  onClick={() => confirm(review)}
                >
                  {review.action === 'remove'
                    ? t('Remove pack', 'Retirer le pack')
                    : t('Restore version', 'Rétablir la version')}
                </button>
              )}
            </footer>
          </div>
        </Dialog>
      )}
    </>
  )
}
