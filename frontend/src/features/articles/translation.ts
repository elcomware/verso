import { newArticle, type Article, type ArticleLocale } from './articlePlan.ts'
import { textKinds } from './articleText.ts'
import { reviseRichText } from '../typography/richStyle.ts'
export type Segment = {
  key: string
  source: string
  limit: number
  apply: (draft: Article, value: string) => void
}
export type Approval = { source: string; value: string }
export type Version = { version: number; approved: Record<string, Approval> }

export function segments(a: Article) {
  const result: Segment[] = []
  function add(key: string, source: string | undefined, limit: number, apply: Segment['apply']) {
    if (source?.trim()) result.push({ key, source, limit, apply })
  }
  add('title', a.title, 300, (draft, value) => {
    draft.title = value
  })
  add('excerpt', a.excerpt, 1000, (draft, value) => {
    draft.excerpt = value
  })
  a.blocks.forEach((b, i) => {
    if (textKinds.includes(b.kind) || b.kind === 'button')
      add(b.id + ':text', b.text, 16000, (draft, value) => {
        const block = draft.blocks[i]
        if (block.runs) block.runs = reviseRichText(block.runs, b.text, value)
        block.text = value
      })
    for (const key of ['alt', 'caption'] as const)
      add(b.id + ':' + key, b[key], 1000, (draft, value) => {
        draft.blocks[i][key] = value
      })
    b.cells?.forEach((row, r) =>
      row.forEach((text, c) =>
        add(b.id + ':cell:' + r + ':' + c, text, 500, (draft, value) => {
          draft.blocks[i].cells![r][c] = value
        }),
      ),
    )
  })
  return result
}

export function translatedDraft(a: Article, locale: ArticleLocale, approved: Version['approved']) {
  const next = newArticle(a.zone, locale, a.kind)
  next.blocks = structuredClone(a.blocks)
  if (a.layout) next.layout = structuredClone(a.layout)
  for (const segment of segments(a)) {
    const match = approved[segment.key]
    if (
      !match ||
      match.source !== segment.source ||
      typeof match.value !== 'string' ||
      !match.value.trim() ||
      match.value.length > segment.limit
    )
      throw Error('Incomplete translation')
    segment.apply(next, match.value)
  }
  return next
}
