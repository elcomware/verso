import { validFormat } from './formats.ts'
import { stack, type Span } from './layers.ts'
import type { Copy, Format, Locale, Page } from './model.ts'

type Variant = { value: string; runs?: Span[] }
type Fields = Partial<Record<keyof Copy, Variant>>
type Languages = Partial<Record<Locale, Fields>>
export type CopyOverrides = Partial<Record<Format, Languages>>
const languages = ['en', 'fr'] as const
const names: (keyof Copy)[] = ['title', 'label', 'body', 'footer', 'caption', 'alt']

function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0
}

export function validCopyOverrides(v: unknown) {
  if (!object(v)) return false
  for (const [format, words] of Object.entries(v)) {
    if (!validFormat(format) || !object(words)) return false
    for (const [lang, fields] of Object.entries(words)) {
      if ((lang !== 'en' && lang !== 'fr') || !object(fields)) return false
      for (const [name, entry] of Object.entries(fields)) {
        if (
          !names.includes(name as keyof Copy) ||
          !object(entry) ||
          Object.keys(entry).some((k) => k !== 'value' && k !== 'runs') ||
          typeof entry.value !== 'string' ||
          entry.value.length > 4000
        )
          return false
        if (entry.runs === undefined) continue
        if (
          name === 'caption' ||
          name === 'alt' ||
          !Array.isArray(entry.runs) ||
          entry.runs.length > 256
        )
          return false
        let end = 0
        for (const run of entry.runs as Span[]) {
          if (
            !run ||
            !Number.isInteger(run.from) ||
            run.from < end ||
            !Number.isInteger(run.to) ||
            run.to <= run.from ||
            run.to > entry.value.length ||
            (run.ink !== undefined &&
              (typeof run.ink !== 'string' || !/^#[a-f0-9]{6}$/i.test(run.ink))) ||
            [run.bold, run.italic, run.underline].some(
              (flag) => flag !== undefined && typeof flag !== 'boolean',
            )
          )
            return false
          end = run.to
        }
      }
    }
  }
  return true
}

export function toggleCopy(page: Page, format: Format, lang: Locale, field: keyof Copy): Partial<Page> {
  const sizes = { ...page.copyOverrides }
  const words = { ...sizes[format] }
  const fields = { ...words[lang] }
  if (fields[field]) delete fields[field]
  else {
    const runs = stack(page).find((layer) => layer.field === field)?.runs?.[lang]
    fields[field] = { value: page[lang][field], ...(runs?.length ? { runs } : {}) }
  }
  if (Object.keys(fields).length) words[lang] = fields
  else delete words[lang]
  if (Object.keys(words).length) sizes[format] = words
  else delete sizes[format]
  return { copyOverrides: Object.keys(sizes).length ? sizes : undefined }
}

export function copyForSize(page: Page, format: Format, lang: Locale) {
  const fields = page.copyOverrides?.[format]?.[lang]
  if (!fields) return page[lang]
  const copy = { ...page[lang] }
  for (const key of names) {
    const word = fields[key]
    if (word) copy[key] = word.value
  }
  return copy
}

// This temporary page is only for editing or rendering. Project files always
// contain the shared text and the sparse exceptions, never a flattened copy.
export function pageForSize(page: Page, format: Format): Page {
  const local = page.copyOverrides?.[format]
  if (!local) return page
  const { copyOverrides: _, ...view } = page
  view.en = copyForSize(page, format, 'en')
  view.fr = copyForSize(page, format, 'fr')
  if (page.layers)
    view.layers = page.layers.map((l) => {
      if (!l.field) return l
      const field = l.field
      if (!languages.some((lang) => local[lang]?.[field])) return l
      const runs = { ...l.runs }
      for (const lang of languages) {
        const word = local[lang]?.[field]
        if (word) runs[lang] = word.runs
      }
      return { ...l, runs }
    })
  return view
}

// Split an ordinary editor patch into shared and size-specific parts.
// Formatting ranges are UTF-16 offsets and must stay with their exact string.
export function sharedPatch(master: Page, format: Format, patch: Partial<Page>): Partial<Page> {
  const local = master.copyOverrides?.[format]
  if (!local || 'copyOverrides' in patch || !(patch.layers || patch.en || patch.fr)) return patch
  const out = { ...patch }
  const words = { ...local }
  for (const lang of languages) {
    const fields = { ...local[lang] }
    if (!local[lang]) continue
    words[lang] = fields
    const copy = patch[lang] && { ...patch[lang] }
    if (copy) {
      for (const key of names) {
        const word = fields[key]
        if (!word) continue
        fields[key] = { ...word, value: copy[key] }
        copy[key] = master[lang][key]
      }
      out[lang] = copy
    }
    if (out.layers)
      out.layers = out.layers.map((l) => {
        if (!l.field) return l
        const word = fields[l.field]
        if (!word) return l
        fields[l.field] = { ...word, runs: l.runs?.[lang] }
        const runs = { ...l.runs }
        const original = stack(master).find((other) => other.id === l.id)?.runs?.[lang]
        if (original) runs[lang] = original
        else delete runs[lang]
        return { ...l, runs: Object.keys(runs).length ? runs : undefined }
      })
  }
  return { ...out, copyOverrides: { ...master.copyOverrides, [format]: words } }
}

// Keep required stock attribution on every existing version.
export function addCredit(page: Page, add: (caption: string) => string): Page {
  const channelCaptions = { ...page.channelCaptions }
  for (const lang of languages) {
    const posts = channelCaptions[lang]
    if (posts)
      channelCaptions[lang] = Object.fromEntries(
        Object.entries(posts).map(([id, caption]) => [id, add(caption)]),
      )
  }
  const copyOverrides = { ...page.copyOverrides }
  for (const format of Object.keys(copyOverrides) as Format[]) {
    const words = { ...copyOverrides[format] }
    for (const lang of languages) {
      const caption = words[lang]?.caption
      if (caption) words[lang] = { ...words[lang], caption: { value: add(caption.value) } }
    }
    copyOverrides[format] = words
  }
  return {
    ...page,
    ...(page.copyOverrides ? { copyOverrides } : {}),
    ...(page.channelCaptions ? { channelCaptions } : {}),
    en: { ...page.en, caption: add(page.en.caption) },
    fr: { ...page.fr, caption: add(page.fr.caption) },
  }
}
