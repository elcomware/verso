import { maxVideoScenes, maxVideoSeconds } from '../plans/plans.ts'
import type { Locale, Project } from '../projects/model.ts'
import { frameClock } from '../animation/timing.ts'

export const maxComments = 150
export const maxCommentLength = 1200

// These coordinates identify the reviewed revision. Page numbers and global
// time can change on the next edit, so navigation uses the stable page ID
// and an offset within that page. A deleted page never retargets a comment.
export type ReviewComment = {
  id: string
  projectId: string
  revision: number
  pageId: string
  pageNumber: number
  moment?: { atMs: number; offsetMs: number }
  text: string
  locale: Locale
  state: 'open' | 'resolved'
  createdMs: number
}

const validId = (v: unknown) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v)
const positive = (v: number) => Number.isSafeInteger(v) && v > 0
export function validComments(values: unknown): values is ReviewComment[] {
  if (!Array.isArray(values) || !values.length || values.length > maxComments) return false
  const ids = new Set<string>()
  for (const c of values) {
    if (
      !c ||
      !validId(c.id) ||
      ids.has(c.id) ||
      !validId(c.pageId) ||
      !validId(c.projectId) ||
      !positive(c.revision) ||
      !positive(c.createdMs) ||
      c.createdMs > 253402300799999 ||
      !positive(c.pageNumber) ||
      c.pageNumber > maxVideoScenes ||
      !['en', 'fr'].includes(c.locale) ||
      !['open', 'resolved'].includes(c.state) ||
      typeof c.text !== 'string' ||
      !c.text.trim() ||
      c.text.length > maxCommentLength ||
      Object.keys(c).some(
        (k) =>
          ![
            'id',
            'projectId',
            'revision',
            'pageId',
            'pageNumber',
            'moment',
            'text',
            'locale',
            'state',
            'createdMs',
          ].includes(k),
      )
    )
      return false
    ids.add(c.id)
    if (c.moment !== undefined) {
      if (!c.moment || Object.keys(c.moment).length !== 2) return false
      const { atMs, offsetMs } = c.moment
      const start = atMs - offsetMs
      if (
        !Number.isSafeInteger(atMs) || atMs>=maxVideoSeconds*1000 ||
        !Number.isSafeInteger(offsetMs) ||
        offsetMs < 0 ||
        offsetMs >= 15000 ||
        start < (c.pageNumber - 1) * 1000 ||
        start > (c.pageNumber - 1) * 15000
      )
        return false
    }
  }
  return true
}

export function displayMoment(ms: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const fraction = String(ms % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '')
  return (
    pad(Math.floor(ms / 60000)) + ':' + pad(Math.floor(ms / 1000) % 60) + (fraction ? '.' + fraction : '')
  )
}

export function parseMoment(value: string) {
  const parts = /^(\d{1,2}):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(value.trim())
  if (!parts) return NaN
  return (Number(parts[1]) * 60 + Number(parts[2])) * 1000 + Number((parts[3] || '').padEnd(3, '0'))
}

export function commentAnchor(p: Project, index: number, atMs?: number) {
  let moment: ReviewComment['moment']
  if (atMs !== undefined) {
    const clock = frameClock(p.pages)
    if (!Number.isSafeInteger(atMs) || atMs>=maxVideoSeconds*1000 || atMs < 0 || atMs >= Math.round(clock.duration * 1000)) return
    index = clock.cuts.filter((cut) => Math.round(cut.start * 1000) <= atMs).length - 1
    moment = { atMs, offsetMs: atMs - Math.round(clock.cuts[index].start * 1000) }
  }
  const page = p.pages[index]
  if (!page) return
  return { projectId: p.id, pageId: page.id, pageNumber: index + 1, moment }
}

export function locateComment(p: Project, comment: ReviewComment) {
  const index = p.pages.findIndex((page) => page.id === comment.pageId)
  if (index < 0) return
  const clock = frameClock(p.pages)
  const start = Math.round(clock.cuts[index].start * 1000)
  const end = Math.round((clock.cuts[index + 1]?.start ?? clock.duration) * 1000)
  const ms = start + (comment.moment?.offsetMs ?? 0)
  return ms < end ? { index, ms } : undefined
}
