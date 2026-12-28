// A small, authored reference for controlled writing. Index once by language,
// scope and grammatical role. No model, external dictionary or I/O at lookup.
import type { Brief, Goal, Kind, Language, Platform } from './types.ts'

type Person = 'family' | 'staff' | 'unspecified'
export type Scope = 'headline' | 'paragraph' | 'caption' | 'closing'
export type Purpose = 'question' | 'instruction' | 'invitation'
export type Context = {
  reader: Person
  role: Purpose
  format: Kind
  scope: Scope
  destination?: Platform
  register: Brief['tone']
  language: Language
  form: 'fragment' | 'prose' | 'spoken' | 'label'
  rule: string
}

const intent: Record<Goal, Purpose> = {
  explain: 'question', guide: 'instruction', invite: 'invitation',
}
const family = /^(?:parents?|families|family|familles?|guardians?|responsables legaux)\b/
const staff = /^(?:school leaders?|staff|admissions teams?|directions?|personnel|equipes? des admissions)\b/

export function readerFor(audience: string): Person {
  const key = audience.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  // Mixed audiences need a neutral point of view.
  const audiences=key.split(/\s*(?:\b(?:and|et|or|ou)\b|[&/,+])\s*/)
  if (audiences.length>1) {
    if (audiences.every(part=>family.test(part))) return 'family'
    if (audiences.every(part=>staff.test(part))) return 'staff'
    return 'unspecified'
  }
  if (family.test(key)) return 'family'
  if (staff.test(key)) return 'staff'
  return 'unspecified'
}

export function context(brief: Brief, format: Kind, scope: Scope, destination?:Platform): Context {
  const form = scope === 'headline' ? 'fragment' :
    scope === 'paragraph' && format === 'video' ? 'spoken' :
    scope === 'paragraph' && (format === 'diagram' || format === 'infographic') ? 'label' : 'prose'
  const role = intent[brief.goal]
  const reader = readerFor(brief.audience)
  return { reader, role, format, scope, register: brief.tone, language: brief.lang, form, ...(destination?{destination}:{}),
    rule: [brief.lang, format, scope, role, reader, brief.tone,destination].filter(Boolean).join('.') }
}

export type Finding = {
  category: 'grammar' | 'inflection' | 'style'
  rule: string
  from: number
  to: number
  original: string
  suggestion: string
  explanation: string
}

export { reviewSentence } from './grammar.ts'
