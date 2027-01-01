import { features } from '../../app/release'
import { useMemo, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { brandLocked, neutral, validBrand, withBrand, sameBrand, type Brand } from '../brand/brand'
import type { Format, Locale, Page } from '../projects/model'
import { studioFetch } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { Preview } from '../rendering/Preview'
import './kitReleases.css'

type Summary = { version: number; name: string }
type Props = {
  draft: Brand
  ready: boolean
  page: Page
  format: Format
  locale: Locale
  migrate: (brand: Brand) => void
}

const endpoint = '/api/kit-releases'
export function KitReleases({ draft, ready, page, format, locale, migrate }: Props) {
  const rights = usePolicy()
  const t = (en: string, fr: string) => locale === 'fr' ? fr : en
  const [versions, list] = useState<Summary[]>()
  const [selected, select] = useState<{ version: number; brand: Brand }>()
  const [busy, wait] = useState(false)
  const [problem, report] = useState('')
  const [notice, say] = useState('')
  const locked = brandLocked(page)
  const current = page.brand ?? neutral
  const preview = useMemo(() => selected && withBrand(page, selected.brand), [page, selected])
  const fields: [keyof Brand, string][] = [
    ['name', t('Name', 'Nom')], ['ink', t('Ink', 'Encre')], ['paper', t('Paper', 'Papier')],
    ['accent', 'Accent'], ['extraSwatches',t('Extra swatches','Couleurs supplémentaires')], ['font', t('Body', 'Corps')], ['heading', t('Heading', 'Titre')], ['labelStyle',t('Label','Libellé')], ['logo', 'Logo'],
  ]
  const differences = fields.filter(([key]) => key==='extraSwatches'?JSON.stringify(current.extraSwatches??[])!==JSON.stringify(selected?.brand.extraSwatches??[]):key==='labelStyle'?current.labelStyle?.face!==selected?.brand.labelStyle?.face||current.labelStyle?.bold!==selected?.brand.labelStyle?.bold:current[key] !== selected?.brand[key])
  const base = versions?.[0]?.version ?? 0
  const identical = selected && selected.version === base && sameBrand(draft,selected.brand)
  if (!features.teams || !rights.signedIn || !rights.can('projects.write')) return null

  async function load(version?: number) {
    if (busy) return
    wait(true)
    report('')
    say('')
    select(undefined)
    try {
      if (!version) {
        const request = await studioFetch(endpoint)
        if (!request.ok) throw Error()
        const all: Summary[] = await request.json()
        list(all)
        if (!all.length) return
        version = all[0].version
      }
      const request = await studioFetch(endpoint + '/' + version)
      if (!request.ok) throw Error()
      const brand: Brand = await request.json()
      if (!validBrand(brand)) throw Error()
      select({ version, brand })
    } catch {
      list(undefined)
      report(t('Could not load approved versions.', 'Impossible de charger les versions approuvées.'))
    } finally {
      wait(false)
    }
  }
  async function approve() {
    if (!rights.can('kits.publish') || !ready || busy || !versions || identical) return
    wait(true)
    report('')
    say('')
    try {
      const response = await studioFetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base, brand: draft }),
      })
      if (!response.ok) {
        if (response.status === 409) {
          list(undefined)
          select(undefined)
          report(t('Review the latest approved version and try again.', 'Vérifiez la dernière version approuvée.'))
          return
        }
        throw Error()
      }
      const result: Summary = await response.json()
      if (result.version !== base + 1) throw Error()
      list([result, ...versions])
      select({ version: result.version, brand: draft })
      say(t('Version approved. Projects are unchanged.', 'Version approuvée. Les projets restent inchangés.'))
    } catch {
      report(t('Approval failed. Check access and reload.', 'Échec de l’approbation. Vérifiez vos droits et rechargez.'))
    } finally {
      wait(false)
    }
  }

  return (
    <details className="kit-releases" onToggle={e => { if (e.currentTarget.open) void load() }}>
      <summary>{t('Approved kit versions', 'Versions approuvées')}</summary>
      <div aria-busy={busy}>
        <small>{t('Local to this profile. Approving a kit keeps your default and saved projects intact.',
          'Ce profil uniquement. L’approbation conserve vos réglages et vos projets.')}</small>
        {problem && <p role="alert">{problem}</p>}
        {notice && <p role="status">{notice}</p>}
        {busy && <small role="status">{t('Please wait…', 'Un instant…')}</small>}
        {problem && <button className="lineBtn" disabled={busy} onClick={() => void load()}>
          {t('Reload versions', 'Recharger les versions')}
        </button>}
        {versions && (versions.length ? (
          <label className="field">
            {t('Approved version', 'Version approuvée')}
            <select disabled={busy} value={selected?.version ?? ''} onChange={e => void load(Number(e.target.value))}>
              {versions.map(v => <option key={v.version} value={v.version}>v{v.version} · {v.name}</option>)}
            </select>
          </label>
        ) : <small>{t('No approved versions yet.', 'Aucune version approuvée.')}</small>)}
        {selected && preview && (locked
          ? <small>{t('This page has locked brand elements.', 'Les éléments de marque sont verrouillés.')}</small>
          : differences.length ? (
            <>
              <div className="kit-comparison">
                <figure>
                  <Preview p={page} lang={locale} format={format} scale={0.2} />
                  <figcaption>{t('Current page', 'Page actuelle')}</figcaption>
                </figure>
                <figure>
                  <Preview p={preview} lang={locale} format={format} scale={0.2} />
                  <figcaption>{t('Preview', 'Aperçu')} · v{selected.version}</figcaption>
                </figure>
              </div>
              <ul>
                {differences.map(([key, title]) => (
                  <li key={key}>
                    <strong>{title}</strong>{' '}
                    {key === 'logo'
                      ? !selected.brand.logo ? t('removed', 'retiré') : current.logo ? t('replaced', 'remplacé') : t('added', 'ajouté')
                      : key==='extraSwatches' ? <>{current.extraSwatches?.join(', ')||t('None','Aucune')} → {selected.brand.extraSwatches?.join(', ')||t('None','Aucune')}</>
                      : key==='labelStyle' ? <>{current.labelStyle?current.labelStyle.face+' · '+(current.labelStyle.bold?t('Bold','Gras'):t('Regular','Normal')):t('Default','Par défaut')} → {selected.brand.labelStyle?selected.brand.labelStyle.face+' · '+(selected.brand.labelStyle.bold?t('Bold','Gras'):t('Regular','Normal')):t('Default','Par défaut')}</>
                      : <>{current[key] || current.font} → {selected.brand[key] || selected.brand.font}</>}
                  </li>
                ))}
              </ul>
              <button className="lineBtn" disabled={busy || !ready} onClick={() => migrate(selected.brand)}>
                {t('Apply to this page', 'Appliquer à cette page')} · v{selected.version}
              </button>
              <small>{t('Use Undo to revert, or choose an earlier version after reopening.',
                'Annulez la modification ou choisissez une version antérieure après réouverture.')}</small>
            </>
          ) : <small>{t('This page matches', 'Cette page correspond à')} v{selected.version}.</small>)}
        {rights.can('kits.publish') && versions && (
          <button className="lineBtn" disabled={!ready || busy || !!identical} onClick={() => void approve()}>
            <ShieldCheck size={16} />{t('Approve draft', 'Approuver le brouillon')} · v{base + 1}
          </button>
        )}
      </div>
    </details>
  )
}
