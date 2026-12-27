// A small, authored reference for controlled writing. Index once by language,
// scope and grammatical role. No model, external dictionary or I/O at lookup.
import type { Brief, Goal, Kind, Language } from './types.ts'

type Person = 'family' | 'staff' | 'unspecified'
export type Scope = 'headline' | 'paragraph' | 'caption' | 'closing'
export type Purpose = 'question' | 'instruction' | 'invitation'
export type Context = {
  reader: Person
  role: Purpose
  format: Kind
  scope: Scope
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
  if (family.test(key)) return 'family'
  if (staff.test(key)) return 'staff'
  return 'unspecified'
}

export function context(brief: Brief, format: Kind, scope: Scope): Context {
  const form = scope === 'headline' ? 'fragment' :
    scope === 'paragraph' && format === 'video' ? 'spoken' :
    scope === 'paragraph' && (format === 'diagram' || format === 'infographic') ? 'label' : 'prose'
  const role = intent[brief.goal]
  const reader = readerFor(brief.audience)
  return { reader, role, format, scope, register: brief.tone, language: brief.lang, form,
    rule: [brief.lang, format, scope, role, reader, brief.tone].join('.') }
}

export type Finding = {
  rule: string
  from: number
  to: number
  original: string
  suggestion: string
  explanation: string
}

// Positive lists only. Do not infer the number of arbitrary names from a
// final s. Match a simple clause at a sentence boundary, never inside a quote.
const forms = {
  en: {
    single: ['the school', 'the parent', 'the teacher', 'the student', 'she', 'he', 'it'],
    plural: ['the schools', 'the parents', 'the teachers', 'the students', 'they', 'we'],
    verbs: [['is','are'], ['has','have'], ['checks','check'], ['receives','receive'], ['needs','need']],
  },
  fr: {
    single: ["l'école", 'le parent', 'la famille', "l'élève", 'elle', 'il'],
    plural: ['les écoles', 'les parents', 'les familles', 'les élèves', 'elles', 'ils'],
    verbs: [['est','sont'], ['a','ont'], ['vérifie','vérifient'], ['reçoit','reçoivent'], ['demande','demandent']],
  },
}
function makeTable(lang: Language) {
  const table = new Map<string, string>()
  const { single, plural, verbs } = forms[lang]
  for (const [one, many] of verbs) {
    for (const subject of single) table.set(subject + ' ' + many, one)
    for (const subject of plural) table.set(subject + ' ' + one, many)
  }
  return table
}
const tables = { en: makeTable('en'), fr: makeTable('fr') }

// UTF-16 offsets apply to this exact source. The caller retains the original
// and decides whether to show a suggestion. No method edits the text.
export function reviewSentence(text: string, plan: Context): Finding[] {
  if (plan.form === 'label' || plan.form === 'fragment' || text.length > 16000) return []
  const lang = plan.language
  const findings: Finding[] = []
  const clauses = /(?:^|[.!?]\s+|\n)[ \t]*([\p{L}\p{M}'’]+(?:[ \t]+[\p{L}\p{M}'’]+){1,2})/gu
  for (const clause of text.matchAll(clauses)) {
    const phrase = clause[1]
    const words = [...phrase.matchAll(/[\p{L}\p{M}'’]+/gu)]
    const start = clause.index + clause[0].length - phrase.length
    for (let n = words.length; n >= 2; n--) {
      const key = words.slice(0, n).map(w => w[0]).join(' ').normalize('NFC').toLowerCase().replaceAll('’', "'")
      const suggestion = tables[lang].get(key)
      if (!suggestion) continue
      const token = words[n-1]
      const original = token[0]
      const from = start + token.index
      const to = from + original.length
      // Skip hyphenated constructions, quoted labels, titles and all-caps.
      if (/[-–’'":]/.test(text[to] ?? '') || original !== original.toLowerCase()) continue
      findings.push({ rule:lang + '.present.subject-verb', from, to, original, suggestion,
        explanation: lang === 'fr' ? 'Vérifiez l’accord du verbe avec le sujet.' :
          'Check that the verb agrees with its subject.' })
      break
    }
  }
  return findings
}
