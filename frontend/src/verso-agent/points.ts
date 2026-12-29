// Approved local material. A source is private metadata and never part of the brief.
import type { Campaign, Point, Preferences, Reference, Variant } from './contract.ts'
import type { Language } from './types.ts'

export const categories = ['fact','product','service','problem','term','publication'] as const
export const statuses = ['pending','approved','revoked'] as const
export const maxPoints = 30

// R6 saved only approved entries. Limit that interpretation to its exact shape.
// In particular, missing status on a categorised entry cannot imply approval.
function validReference(f: Reference) {
  return f && (f.lang === 'en' || f.lang === 'fr') &&
    typeof f.text === 'string' && !!f.text.trim() && f.text.length <= 220
}
export function validSelections(rows: Reference[]) {
  return Array.isArray(rows) && rows.length <= 8 && rows.every(f =>
    validReference(f) && Object.keys(f).every(k => k === 'lang' || k === 'text'))
}
export function validPoints(rows: Preferences['facts']) {
  return Array.isArray(rows) && rows.length <= maxPoints && rows.every(f => {
    if (!validReference(f) || (f.source !== undefined && (typeof f.source !== 'string' || f.source.length > 160))) return false
    const fields = Object.keys(f).filter(k => !['lang','text','source'].includes(k))
    if (!fields.length) return !('status' in f || 'category' in f)
    return fields.length === 2 && !!f.category && !!f.status &&
      categories.includes(f.category) && statuses.includes(f.status) && fields.includes('category') && fields.includes('status')
  })
}
export function libraryPoints(rows: Preferences['facts']): Point[] {
  return validPoints(rows) ? rows.map(f => ({...f, category:f.category ?? 'fact', status:f.status ?? 'approved'})) : []
}

export const pointKey = (s: string) => s.normalize('NFKC').trim().replace(/\s+/gu, ' ').replace(/[’ʼ]/g,"'").toLowerCase()
const searchKey = (s: string) => pointKey(s).normalize('NFD').replace(/\p{M}/gu,'').replace(/œ/g,'oe')
const stop = new Set(('and are can for from how that the this with you your aux ces des est les mon nos par pas pour que qui sur une vos avec dans leur plus cette notre votre vous nous').split(' '))
function words(s: string) {
  return (searchKey(s).match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length >= 3 && !stop.has(w))
}
function withdrawn(points: Point[], lang: Language) {
  return new Set(points.filter(f => f.lang === lang && f.status !== 'approved').map(f => pointKey(f.text)))
}

// An explicit search may look up a source. Topic ranking uses only the visible
// point itself, never a source or the private entries excluded by approval.
export function searchPoints(points: Point[], query: string, category: Point['category'] | '') {
  const terms = searchKey(query).split(' ').filter(Boolean)
  return points.filter(f => {
    if (category && category !== f.category) return false
    const full = searchKey(f.text + ' ' + (f.source ?? ''))
    return terms.every(term => full.includes(term))
  })
}
export function suggestions(s: Campaign, query = '', category: Point['category'] | '' = '') {
  const points = libraryPoints(s.prefs.facts)
  const blocked = withdrawn(points, s.brief.lang)
  const available = points.filter(f => f.lang === s.brief.lang && f.status === 'approved' && !blocked.has(pointKey(f.text)))
  const topic = new Set(words(s.brief.topic))
  return searchPoints(available, query, category).map(point => ({
    point, matches:[...new Set(words(point.text).filter(w => topic.has(w)))].length,
  })).sort((a,b) => b.matches - a.matches)
}

// Record selection separately from the user's words. Removing or correcting a
// library entry must neither rewrite a draft nor silently license its old text.
export function selectPoint(s: Campaign, text: string): Campaign | undefined {
  const current = s.brief.facts.filter(f => f.trim())
  if (current.length >= 8 || current.some(f => pointKey(f) === pointKey(text))) return
  const match = suggestions(s).find(({point}) => point.text === text)
  if (!match) return
  const lang = s.brief.lang
  return {...s, brief:{...s.brief,facts:[...current,text]},
    selectedPoints:[...(s.selectedPoints ?? []), {lang,text}]}
}

export function replacePoints(s: Campaign, facts: Point[]): Campaign {
  const lang = s.brief.lang
  const seen = new Set((s.selectedPoints ?? []).map(f => pointKey(f.text)))
  const selected = [...(s.selectedPoints ?? [])]
  // Older briefs contain only the selected text. Bind such matches before an
  // edit, withdrawal or deletion so that they cannot become untracked copies.
  for (const f of [...s.prefs.facts,...facts]) {
    const key = pointKey(f.text)
    if (f.lang === lang && !seen.has(key) && s.brief.facts.some(n => pointKey(n) === key)) {
      selected.push({lang,text:f.text})
      seen.add(key)
    }
  }
  return {...s, prefs:{...s.prefs,facts}, ...(selected.length ? {selectedPoints:selected} : {})}
}

export function unavailablePoints(s: Campaign) {
  const all = libraryPoints(s.prefs.facts)
  const blocked = withdrawn(all, s.brief.lang)
  const selected = s.selectedPoints ?? []
  const allowed = new Set(all.filter(f => f.lang === s.brief.lang && f.status === 'approved').map(f => f.text))
  return s.brief.facts.filter(note => {
    const key = pointKey(note)
    if (!key) return false
    return (s.prefs.facts.length > 0 && !all.length) || blocked.has(key) ||
      selected.some(f => pointKey(f.text) === key && (f.lang !== s.brief.lang || !allowed.has(f.text)))
  })
}

// Keep the provenance of verbatim selections private to the variant. A stale
// lock must not smuggle withdrawn material back after the author removes the
// point from the brief. Existing text stays untouched until an explicit rewrite.
export function affectedLocks(s: Campaign, v: Variant) {
  if (!v.captionLocked && !v.copy.sections.some(row=>row.locked)) return
  const prior = v.selectedPoints ?? []
  const selected = new Set(s.brief.facts.map(pointKey))
  const forbidden = new Set(unavailablePoints(s).map(pointKey))
  const allowed = new Set(libraryPoints(s.prefs.facts).filter(f=>f.lang===s.brief.lang && f.status==='approved').map(f=>f.text))
  for (const f of prior) {
    const key = pointKey(f.text)
    if (f.lang !== s.brief.lang || !selected.has(key) || !allowed.has(f.text)) forbidden.add(key)
  }
  // Older variants predate the selection list. Check their original brief
  // against withdrawn entries, never against unrelated words in free text.
  if (!prior.length) {
    const blocked = withdrawn(libraryPoints(s.prefs.facts),s.brief.lang)
    if (blocked.size) {
      try {
        const facts = JSON.parse(v.source)?.[0]?.facts
        if (Array.isArray(facts)) for (const text of facts)
          if (typeof text==='string' && blocked.has(pointKey(text))) forbidden.add(pointKey(text))
      } catch { /* A stale non-JSON fingerprint cannot identify old selections. */ }
    }
  }
  if (!forbidden.size) return
  const has = (text:string) => {
    const normal = pointKey(text)
    return [...forbidden].some(key=>normal.includes(key))
  }
  const sections = v.copy.sections.map(row=>!!row.locked && (has(row.title)||has(row.body)))
  const caption = v.captionLocked && has(v.copy.caption)
  return sections.some(Boolean)||caption ? {sections,caption} : undefined
}

export function lockIssue(fr:boolean) {
  return fr ? 'Déverrouillez les passages concernés dans Sujet avant de réécrire le brouillon.' :
    'Unlock the affected text in Brief before rewriting this draft.'
}

export function approvalIssue(s: Campaign, fr: boolean) {
  const active = s.variants[s.active]
  if (s.stage >= 3 && active && affectedLocks(s,active)) return lockIssue(fr)
  return !unavailablePoints(s).length ? '' : fr ?
    'Un point n’est plus approuvé dans cette langue. Retirez-le du sujet ou vérifiez la bibliothèque dans Paramètres → Rédaction.' :
    'A point is no longer approved in this language. Remove it from the brief or check the library in Settings → Writing.'
}
