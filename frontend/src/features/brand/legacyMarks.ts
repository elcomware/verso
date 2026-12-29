import type { Page, Project, Locale } from '../projects/model'
import { studioFetch } from '../../adapters/platform'

// The original logo choice and crop stay in the legacy page. Materialise
// the pixels only for the current render, never in an editable document.
export function needsMark(p: Page) {
  return (
    (!p.brand || (p.edition === 'account-brand' && !p.brand.logo)) &&
    p.logo !== 'none' &&
    (!p.layers?.length || p.layers.some((l) => l.kind === 'brand' && !l.hidden && l.opacity !== 0))
  )
}

export function markNotice(lang: Locale) {
  return lang === 'fr'
    ? 'Logo indisponible. Connectez le compte autorisé ou appliquez votre propre marque avant l’export.'
    : 'Logo unavailable. Connect the authorised account or apply your own brand before exporting.'
}

type Marks = HTMLImageElement[]
const prepared = new WeakMap<Page, HTMLImageElement>()
let pending: Promise<Marks | null> | undefined

function requestMarks() {
  if (!pending)
    pending = (async () => {
      const res = await studioFetch('/api/account/legacy-marks', { cache: 'no-store' })
      if (!res.ok) return null
      const items: unknown = await res.json()
      if (!Array.isArray(items) || items.length !== 3) return null
      return Promise.all(
        items.map(async (data) => {
          if (typeof data !== 'string' || data.length > 270000 || !data.startsWith('iVBORw0KGgo'))
            throw Error()
          const img = new Image()
          img.src = 'data:image/png;base64,' + data
          await img.decode()
          return img
        }),
      )
    })()
      .catch(() => null)
      .finally(() => {
        pending = undefined
      })
  return pending
}

const index = (p: Page) => (p.logo === 'mark' ? 0 : p.light ? 1 : 2)

export async function legacyMark(p: Page) {
  if (!needsMark(p)) return null
  return prepared.get(p) ?? (await requestMarks())?.[index(p)] ?? null
}

// Share one verified response between the frames of one export. Only
// disposable page copies are keys. New exports require a fresh grant.
export async function prepareMarks(doc: Project, selected?: number): Promise<Project> {
  const required = (p: Page, i: number) => (selected === undefined || selected === i) && needsMark(p)
  if (!doc.pages.some(required)) return doc
  const marks = await requestMarks()
  if (!marks) throw Error(markNotice(doc.locale))
  return {
    ...doc,
    pages: doc.pages.map((p, i) => {
      if (!required(p, i)) return p
      const copy = { ...p }
      prepared.set(copy, marks[index(copy)])
      return copy
    }),
  }
}
