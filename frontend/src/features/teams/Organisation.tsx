import { useEffect, useMemo, useState } from 'react'
import { LockKeyhole, ChevronRight, AlertTriangle } from 'lucide-react'
import type { Project, Format, Locale } from '../projects/model'
import { importProject } from '../projects/model'
import { studioFetch } from '../../adapters/platform'
import { Preview } from '../rendering/Preview'
import { Dialog } from '../../ui/UI'
import { campaignProject, campaignVideo, type Campaign } from '../catalog/Campaigns'
import { usePolicy } from '../../app/Policy'
import './organisation.css'

type Catalogue = {
  name: string
  version: number
  ink: string
  paper: string
  accent: string
  palette: string[]
  items: (Omit<Campaign, 'colors'> & { kind: [string, string] })[]
}
type Access = { catalogue: Catalogue; installed: boolean; offline: boolean; until: number }

export function privateDesign(
  kit: Catalogue,
  index: number,
  format: Format,
  locale: Locale,
  inverse: boolean,
  compact: boolean,
) {
  const item = kit.items[index]
  const doc = campaignProject(kit.name, format, locale, inverse, {
    ...item,
    colors: [kit.ink, kit.paper, kit.accent],
  })
  doc.name = kit.name + ' · ' + item.kind[locale === 'fr' ? 1 : 0]
  if (compact)
    for (const p of doc.pages) {
      p.logo = 'mark'
      const l = p.layers?.find((l) => l.kind === 'brand')
      if (l) {
        l.x = 0.844
        l.w = 0.082
      }
    }
  return importProject(JSON.stringify(doc))
}

async function request(method: string) {
  const r = await studioFetch('/api/account/collection', { method, cache: 'no-store' })
  if (r.status === 204 || r.status === 403 || r.status === 404 || r.status === 401) return null
  if (!r.ok) throw Error()
  const result: Access = await r.json()
  const c = result.catalogue
  if (
    !c ||
    c.version !== 1 ||
    !Array.isArray(c.items) ||
    !c.items.length ||
    !Array.isArray(c.palette) ||
    !c.palette.every((v) => /^#[0-9a-f]{6}$/i.test(v)) ||
    !Number.isFinite(result.until) ||
    result.until * 1000 <= Date.now()
  )
    throw Error()
  privateDesign(c, 0, 'portrait', 'en', false, false)
  return result
}

export function Organisation({
  open,
  query,
  shelf,
  hidden,
}: {
  open: (p: Project) => void
  query: string
  shelf: string
  hidden: boolean
}) {
  const [access, set] = useState<Access | null>(null)
  const [shown, show] = useState(false)
  const [busy, wait] = useState(false)
  const [error, failed] = useState(false)
  useEffect(() => {
    let live = true,
      version = 0
    async function read() {
      const n = ++version
      const a = await request('GET').catch(() => null)
      if (live && n === version) {
        set(a)
        if (!a) show(false)
      }
    }
    if (!busy) {
      void read()
      const timer = window.setInterval(read, 60000)
      window.addEventListener('online', read)
      return () => {
        live = false
        clearInterval(timer)
        window.removeEventListener('online', read)
      }
    }
  }, [busy])
  useEffect(() => {
    if (!access) return
    const timer = window.setTimeout(
      () => {
        set(null)
        show(false)
      },
      Math.max(0, access.until * 1000 - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [access])
  if (!access || hidden || shelf === 'Saved' || (shelf === 'Installed' && !access.installed)) return null
  const c = access.catalogue
  if (
    ![c.name, ...c.items.flatMap((i) => [...i.kind, ...i.title, ...i.label])]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase().trim())
  )
    return null
  async function change(remove: boolean) {
    wait(true)
    failed(false)
    try {
      const next = await request(remove ? 'DELETE' : 'POST')
      set(next)
      if (!next) show(false)
    } catch {
      failed(true)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button className="org-row" onClick={() => show(true)}>
        <LockKeyhole size={18} />
        <b>{c.name}</b>
        <span>
          {access.offline ? 'Offline' : access.installed ? 'Installed' : 'Private pack'} ·{' '}
          {c.items.length} series
        </span>
        <ChevronRight size={18} />
      </button>
      {shown && (
        <Dialog title={c.name} width={910} close={() => show(false)}>
          <PrivateStudio access={access} open={open} busy={busy} change={change} />
          {error && (
            <p role="alert">
              <AlertTriangle size={16} /> Could not update the installation. Check your connection.
            </p>
          )}
        </Dialog>
      )}
    </>
  )
}

function PrivateStudio({
  access,
  open,
  busy,
  change,
}: {
  access: Access
  open: (p: Project) => void
  busy: boolean
  change: (remove: boolean) => void
}) {
  const [index, choose] = useState(0),
    [locale, language] = useState<Locale>('en'),
    [format, resize] = useState<Format>('portrait')
  const [inverse, tone] = useState(false),
    [compact, mark] = useState(false),
    [i, page] = useState(0)
  const rights = usePolicy()
  const kit = access.catalogue
  const fr = locale === 'fr',
    t = (en: string, frText: string) => (fr ? frText : en)
  const doc = useMemo(
    () => privateDesign(kit, index, format, locale, inverse, compact),
    [kit, index, format, locale, inverse, compact],
  )
  const allowed =
    rights.enabled('tool.templates') && doc.pages.every((p) => rights.enabled('background.' + p.style))
  function use(kind: string) {
    if (busy || !allowed || !access.installed || access.until * 1000 <= Date.now()) return
    const copy = importProject(JSON.stringify(doc))
    if (kind === 'post') copy.pages = [copy.pages[i]]
    if (copy.pages.length <= rights.pages) open(kind === 'film' ? campaignVideo(copy) : copy)
  }
  return (
    <div className="org-detail">
      <div className="org-art">
        <Preview p={doc.pages[i]} format={format} lang={locale} scale={0.48} />
        <div>
          {doc.pages.map((p, n) => (
            <button
              key={p.id}
              aria-label={'Page ' + (n + 1)}
              aria-pressed={n === i}
              onClick={() => page(n)}
            >
              <Preview p={p} format={format} lang={locale} scale={0.12} />
            </button>
          ))}
        </div>
      </div>
      <div className="org-tools">
        <strong>
          {t('Private collection', 'Collection privée')} · {t('Included', 'Incluse')}
        </strong>
        <select
          aria-label="Collection series"
          value={index}
          onChange={(e) => {
            choose(Number(e.target.value))
            page(0)
          }}
        >
          {kit.items.map((item, n) => (
            <option key={n} value={n}>
              {item.kind[fr ? 1 : 0]}
            </option>
          ))}
        </select>
        <div className="org-controls">
          <select
            aria-label="Collection format"
            value={format}
            onChange={(e) => resize(e.target.value as Format)}
          >
            <option value="portrait">4∶5</option>
            <option value="story">9∶16</option>
            <option value="square">1∶1</option>
            <option value="landscape">16∶9</option>
          </select>
          <button onClick={() => language(fr ? 'en' : 'fr')}>{fr ? 'English' : 'Français'}</button>
          <button onClick={() => tone(!inverse)}>{t('Invert tone', 'Inverser')}</button>
          <button onClick={() => mark(!compact)}>
            {compact ? t('Full logo', 'Logo complet') : t('Symbol', 'Symbole')}
          </button>
        </div>
        <div className="org-swatches">
          {kit.palette.map((color) => (
            <span key={color} title={color} style={{ background: color }} />
          ))}
        </div>
        <span>Montserrat · Inter</span>
        <p>
          {t(
            'Internal use only. Replace sample text and confirm permission for any client references.',
            'Usage interne. Remplacez les exemples et vérifiez les autorisations pour toute mention de client.',
          )}
        </p>
        {access.installed ? (
          <>
            <div className="org-controls">
              <button disabled={busy || !allowed} onClick={() => use('post')}>
                {t('Use this page', 'Cette page')}
              </button>
              <button disabled={busy || !allowed || rights.pages < 3} onClick={() => use('series')}>
                {t('Use carousel', 'Carrousel')}
              </button>
              {rights.enabled('video') && <button disabled={busy || !allowed || rights.pages < 3} onClick={() => use('film')}>
                {t('Video', 'Vidéo')} · 14 s
              </button>}
            </div>
            {!allowed && (
              <p role="status">
                {t(
                  'A required template or background is disabled.',
                  'Un modèle ou un fond nécessaire est désactivé.',
                )}
              </p>
            )}
            <small>
              {t('Offline until', 'Hors ligne jusqu’au')}{' '}
              {new Date(access.until * 1000).toLocaleString(fr ? 'fr-FR' : 'en-GB')}
            </small>
            <button onClick={() => change(true)} disabled={busy}>
              {t('Remove local copy', 'Retirer la copie locale')}
            </button>
          </>
        ) : (
          <button disabled={busy} className="sb dark" onClick={() => change(false)}>
            {t('Install private pack', 'Installer la collection')}
          </button>
        )}
      </div>
    </div>
  )
}
