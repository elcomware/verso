import { useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { families, importProject, type Format, type Locale, type Project } from '../projects/model'
import type { Brand } from './brand'
import { logoOnSurface, surfaceOf, type LogoSurface } from './logoRoles'
import { Preview } from '../rendering/Preview'
import { campaignProject, campaignVideo, type Campaign } from '../catalog/Campaigns'

export type Series = Omit<Campaign, 'colors' | 'markers'> & { kind: [string, string] }
const pair = (v: unknown) =>
  Array.isArray(v) && v.length === 2 && v.every(s => typeof s === 'string' && s.trim() && s.length <= 350)

export function validSeries(value: unknown): value is Series[] {
  const fields = ['kind', 'label', 'title', 'lead', 'subject', 'close', 'body', 'action']
  return Array.isArray(value) && value.length > 0 && value.length <= 20 && value.every(item =>
    item && typeof item === 'object' &&
    Object.keys(item).every(k => [...fields, 'layout', 'styles', 'steps'].includes(k)) &&
    ['plan', 'reflection'].includes(item.layout) && Array.isArray(item.styles) &&
    item.styles.length === 2 && item.styles.every((s: number) => Number.isInteger(s) && s >= 0 && s < families.length) &&
    Array.isArray(item.steps) && item.steps.length === 3 && item.steps.every(pair) &&
    fields.every(k => pair(item[k])) && item.kind.every((s: string) => s.length <= 60))
}

type Source = { brand: Brand; variations: string[]; monochrome?:string;primarySurface?:LogoSurface; series: Series[] }
type Props = { source: Source; open: (p: Project) => void; dirty: boolean; notify: (s: string) => void }

// Local kits use the creator's files. They never reference a private catalogue,
// downloaded store artwork, account identity or subscription credentials.
function edition(source:Source, entry: Series, format: Format, lang: Locale, compact: boolean) {
  const {brand,variations}=source
  const doc = campaignProject(brand.name, format, lang, false, {
    ...entry, colors: [brand.ink, brand.paper, brand.accent],
  }, brand)
  for (const page of doc.pages) {
    const mark = compact && variations[1]
    const logo = logoOnSurface(source,surfaceOf(page.fill??(page.light?brand.paper:brand.ink))??(page.light?'light':'dark'),mark?'monogram':'auto').src
    page.brand = { ...brand, logo }
    page.logo = logo ? 'full' : 'none'
    page.edition = 'local-brand'
    const layer = page.layers?.find(l => l.kind === 'brand')
    if (layer && mark) {
      layer.x = 0.844
      layer.w = 0.082
    }
  }
  doc.name = (brand.name + ' · ' + entry.kind[lang === 'fr' ? 1 : 0]).slice(0, 76)
  return doc
}

export function BrandSeries({ source, open, dirty, notify }: Props) {
  const {brand,variations,series,primarySurface,monochrome}=source
  const rights = usePolicy()
  const t = (en: string, fr: string) => rights.fr ? fr : en
  const [format, size] = useState<Format>('portrait')
  const [lang, language] = useState<Locale>(rights.fr ? 'fr' : 'en')
  const [index, select] = useState(0)
  const [mode, choose] = useState('carousel')
  const [compact, mark] = useState(false)
  const docs = useMemo(() => series.map(item => edition(source, item, format, lang, compact)),
    [brand, variations, series, primarySurface, monochrome, format, lang, compact])
  const current = docs[index] ?? docs[0]
  const pages = mode === 'post' ? current.pages.slice(0, 1) : current.pages
  const issue = dirty ? t('Save the kit first.', 'Enregistrez d’abord le kit.')
    : !rights.can('projects.write') ? t('Editing unavailable.', 'Modification indisponible.')
    : !rights.enabled('tool.templates') || pages.some(p => p.style !== 12 && !rights.enabled('background.' + p.style))
      ? t('A required template or background is disabled.', 'Un modèle ou un fond nécessaire est désactivé.')
    : pages.length > rights.pages ? t('Choose a single post for your page limit.', 'Choisissez une publication unique.')
    : ''

  function start() {
    if (issue || (mode === 'video' && !rights.enabled('video'))) return
    try {
      const draft = importProject(JSON.stringify({ ...current, pages }))
      draft.name = current.name
      open(mode === 'video' ? campaignVideo(draft) : draft)
    } catch {
      notify(t('Check the template or kit settings.', 'Vérifiez le modèle ou le kit.'))
    }
  }

  return <section className="bv-series">
    <div className="bv-series-options">
      <h2>{t('Workspace templates', 'Modèles de cet espace')} · {docs.length}</h2>
      <select data-access="action.brand.series_language" aria-label={t('Series language', 'Langue de la série')} value={lang}
        onChange={e => language(e.target.value as Locale)}>
        <option value="en">English</option><option value="fr">Français</option>
      </select>
      <select data-access="action.brand.series_size" aria-label={t('Series size', 'Taille de la série')} value={format}
        onChange={e => size(e.target.value as Format)}>
        <option value="portrait">4∶5</option><option value="square">1∶1</option>
        <option value="story">9∶16</option><option value="landscape">16∶9</option>
      </select>
      <select data-access="action.brand.series_type" aria-label={t('Series type', 'Type de série')} value={mode} onChange={e => choose(e.target.value)}>
        <option value="post">{t('Post', 'Publication')}</option>
        <option value="carousel">{t('Carousel', 'Carrousel')}</option>
        {rights.enabled('video') && <option value="video">{t('Silent video', 'Vidéo muette')}</option>}
      </select>
      {variations[1] && <button data-access="action.brand.use_symbol" type="button" className="sb" aria-pressed={compact} onClick={() => mark(!compact)}>
        {t('Use symbol', 'Utiliser le symbole')}
      </button>}
    </div>
    <div className="bv-series-cards">
      {docs.map((doc, i) => <button type="button" key={i} aria-pressed={doc === current} onClick={() => select(i)}>
        <Preview p={doc.pages[0]} format={format} lang={lang} scale={.23} />
        <span>{series[i].kind[lang === 'fr' ? 1 : 0]}</span>
      </button>)}
    </div>
    <div className="bv-series-options">
      <button data-access="action.brand.use_selected_design" type="button" className="sb dark" disabled={!!issue} onClick={start}>
        {t('Use selected design', 'Utiliser le modèle')} <ArrowRight />
      </button>
      {issue && <small role="status">{issue}</small>}
    </div>
  </section>
}
