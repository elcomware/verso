import { useEffect, useState } from 'react'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { logoRisks, visibleArtwork, contrastFix } from './checks'
import { measureCopy } from '../rendering/artGuard'
import { needsMark } from './legacyMarks'
import { update, type Layer } from '../layers/layers'
import { formatInfo, type Format, type Locale, type Page } from '../projects/model'
import { load, paint } from '../rendering/render'
import { compose } from '../rendering/scene'
import './brandChecks.css'

type Issue = { layer: Layer; message: string; patch?: Partial<Layer> }
type Proof = { page: Page; format: Format; locale: Locale; issues?: Issue[] }
type Props = {
  page: Page
  format: Format
  locale: Locale
  inspect: (id: string) => void
  change: (patch: Partial<Page>) => void
}

async function artwork(src: string) {
  const img = await load(src)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
  const w = (canvas.width = Math.max(1, Math.round(img.width * scale)))
  const h = (canvas.height = Math.max(1, Math.round(img.height * scale)))
  const c = canvas.getContext('2d')!
  c.drawImage(img, 0, 0, w, h)
  return visibleArtwork(w, h, c.getImageData(0, 0, w, h).data)
}

async function check(page: Page, format: Format, locale: Locale) {
  const fr = locale === 'fr'
  const canvas = document.createElement('canvas')
  await paint(canvas, page, format, locale, 0.5, 0, '', true)
  const scene = compose(page, format, locale)
  const issues: Issue[] = []
  const mark = scene.items.find(({ l }) => l.kind === 'brand' && !l.hidden && l.opacity !== 0)
  if (mark && page.logo !== 'none' && (page.brand?.logo || needsMark(page))) {
    const source = page.brand?.logo ? await artwork(page.brand.logo) : undefined
    if (source?.visible === null)
      issues.push({
        layer: mark.l,
        message: fr ? 'Logo entièrement transparent.' : 'This logo is fully transparent.',
      })
    for (const risk of logoRisks(scene, page.logo, formatInfo(format)[0], source)) {
      const { size, minimum, layer, edge, neighbour } = risk
      const px = Math.ceil(risk.clearance - 1e-6)
      const messages: string[] = []
      if (size < minimum - 1e-6) {
        const label = page.logo === 'mark' ? (fr ? 'Symbole' : 'Mark') : fr ? 'Logo complet' : 'Lockup'
        messages.push(label + ' · ' + Math.floor(size) + ' px · ' + minimum + ' px minimum.')
      }
      if (edge || neighbour) {
        const near = [
          edge && (fr ? 'du bord' : 'the edge'),
          neighbour && (fr ? 'du calque ' : '') + (neighbour.name || neighbour.id),
        ]
          .filter(Boolean)
          .join(fr ? ' et ' : ' and ')
        messages.push(
          fr
            ? 'Laissez ' + px + ' px de marge à partir ' + near + '.'
            : 'Leave ' + px + ' px clear of ' + near + '.',
        )
      }
      issues.push({ layer, message: messages.join(' ') })
    }
  }
  const palette = page.brand ? [page.brand.paper, page.brand.ink] : []
  for (const metric of measureCopy(canvas, scene)) {
    if (metric.ratio >= metric.goal) continue
    const item = scene.items.find((it) => it.l.id === metric.id)!
    const number = (value: number) =>
      value.toLocaleString(fr ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 2 })
    const ratio = number(Math.floor(metric.ratio * 100) / 100)
    issues.push({
      layer: item.l,
      message:
        (fr ? 'Contraste faible' : 'Low contrast') +
        ' · ' +
        ratio +
        '∶1 · ' +
        number(metric.goal) +
        '∶1 minimum.',
      patch: contrastFix(item, palette, metric.goal),
    })
  }
  return issues
}

export function BrandChecks({ page, format, locale, inspect, change }: Props) {
  const [proof, set] = useState<Proof>()
  const fr = locale === 'fr'
  useEffect(() => {
    let live = true
    void check(page, format, locale).then(
      (issues) => {
        if (live) set({ page, format, locale, issues })
      },
      () => {
        if (live) set({ page, format, locale })
      },
    )
    return () => {
      live = false
    }
  }, [page, format, locale])
  if (!proof || proof.page !== page || proof.format !== format || proof.locale !== locale) return null
  if (!proof.issues)
    return (
      <small role="status">
        {fr ? 'Vérification impossible.' : 'This preview could not be checked.'}
      </small>
    )
  if (!proof.issues.length) return null
  return (
    <section className="pe-checks" lang={locale}>
      <strong role="status">
        <TriangleAlert size={16} aria-hidden />
        {fr ? 'Points à vérifier' : 'Check before export'} · {proof.issues.length}
      </strong>
      {proof.issues.map(({ layer, message, patch }) => (
        <div key={layer.id}>
          <button type="button" onClick={() => inspect(layer.id)}>
            <span>
              <b>{layer.name || layer.field || layer.id}</b>
              {message}
            </span>
            <ChevronRight size={16} aria-hidden />
          </button>
          {patch && (
            <button
              type="button"
              className="pe-correct"
              onClick={() => change(update(page, layer, patch))}
            >
              <i aria-hidden style={{ background: patch.textBackground }} />
              {patch.ink
                ? fr
                  ? 'Noir sur blanc · deux langues'
                  : 'Use black on white · both languages'
                : (fr ? 'Fond opaque' : 'Use solid backing') + ' ' + patch.textBackground}
            </button>
          )}
        </div>
      ))}
    </section>
  )
}
