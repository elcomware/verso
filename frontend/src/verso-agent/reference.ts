// A small, authored reference for controlled writing. Index once by language,
// scope and grammatical role. No model, external dictionary or I/O at lookup.
import type { Brief, Goal, Kind, Language, Platform } from './types.ts'

type Person = 'family' | 'staff' | 'customer' | 'unspecified'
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
// Identify the reader, not an organisation mentioned later in the phrase.
// Strip only leading determiners. Mixed or unfamiliar groups stay neutral.
const readers: [Person, RegExp][] = [
  ['family', /^(?:parents?|carers?|families|family|familles?|guardians?|responsables? (?:legal|legaux)|tuteurs?|parentes?|meres?|peres?)\b/],
  ['staff', /^(?:school leaders?|school staff|staff|admissions? (?:officers?|teams?)|teachers?|educators?|principals?|directions?|personnel|equipes? (?:des admissions|pedagogiques?)|enseignant(?:e)?s?|direct(?:eurs?|rices?))\b/],
  ['customer', /^(?:clients?|clientele|customers?|consumers?|consommateurs?|usagers?|end users?|utilisateurs?|utilisatrices?)\b/],
]
function classify(part:string): Person {
  const phrase = part.replace(/^(?:the|our|your|les|des|nos|vos|aux|pour les|for the|for) +/,'')
  if (/^(?:customer|client|parent|family|school) (?:support|service|success|relations|liaison|engagement|outreach)\b/.test(phrase)) return 'unspecified'
  return readers.find(([,pattern])=>pattern.test(phrase))?.[0] ?? 'unspecified'
}
export function readerFor(audience: string): Person {
  const key = audience.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g,' ')
  const audiences = key.split(/\s*(?:\b(?:and|et|or|ou|avec|with)\b|[&/,+;])\s*/).map(classify)
  return audiences.every(group=>group===audiences[0]) ? audiences[0] : 'unspecified'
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
