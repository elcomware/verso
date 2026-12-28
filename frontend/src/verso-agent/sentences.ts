// A dictionary can validate spellings, but it cannot say which verbs make
// sense with a particular object. The editorial layer supplies those pairs.
import type { Brief, Goal, Language } from './types.ts'
import type { Topic } from './lexicon.ts'
import type { Speller } from './spelling.ts'
import { readerFor } from './reference.ts'
import { explain } from './engine.ts'

type Frame = [verbs: [string, string], object: string]
type Context = Topic['domain'] | 'customer' | 'general' | 'family' | 'staff' | 'visit' | 'maintain' | 'homework' | 'workshopHost'
type Pairs = Record<Context, Record<Language, Frame>>
const frames: Pairs = {
  admissions: {
    en: [['check', 'review'], 'the list of required documents'],
    fr: [['vérifier', 'consulter'], 'la liste des pièces à fournir'],
  },
  family: {
    en: [['check', 'review'], 'your application before sending it'],
    fr: [['vérifier', 'examiner'], 'votre dossier avant de le transmettre'],
  },
  staff: {
    en: [['check', 'review'], 'the application before contacting the family'],
    fr: [['vérifier', 'examiner'], 'le dossier avant de contacter la famille'],
  },
  website: {
    en: [['test', 'check'], 'the contact form on a phone'],
    fr: [['tester', 'vérifier'], 'le formulaire de contact sur un téléphone'],
  },
  workflow: {
    en: [['trace', 'review'], 'the path of a single request'],
    fr: [['examiner', 'retracer'], 'le parcours d’une demande'],
  },
  brand: {
    en: [['check', 'test'], 'the logo at its smallest size'],
    fr: [['tester', 'vérifier'], 'le logo au plus petit format'],
  },
  teaching: {
    en: [['compare', 'review'], 'two examples of student work'],
    fr: [['comparer', 'examiner'], 'deux exemples de travaux scolaires'],
  },
  workshop: {
    en: [['prepare', 'choose'], 'one question for the workshop'],
    fr: [['préparer', 'sélectionner'], 'une question pour la séance'],
  },
  visit: {
    en: [['check', 'find'], 'the contact details on your phone'],
    fr: [['chercher', 'vérifier'], 'les coordonnées sur votre téléphone'],
  },
  maintain: {
    en: [['test', 'check'], 'the form before sharing the link with families'],
    fr: [['tester', 'vérifier'], 'le formulaire avant de partager le lien avec les familles'],
  },
  homework: {
    en: [['choose', 'discuss'], 'one example with your child'],
    fr: [['sélectionner', 'examiner'], 'un exemple avec votre enfant'],
  },
  workshopHost: {
    en: [['prepare', 'choose'], 'a question for participants'],
    fr: [['préparer', 'sélectionner'], 'une question pour les participants'],
  },
  funding: {
    en: [['explain','check'], 'the cost of each activity'],
    fr: [['décrire','vérifier'], 'le coût de chaque activité'],
  },
  handover: {
    en: [['review','read'], 'the notes before the next meeting'],
    fr: [['relire','consulter'], 'les consignes avant la prochaine réunion'],
  },
  support: {
    en: [['read','review'], 'the request before replying'],
    fr: [['lire','examiner'], 'la demande avant de répondre'],
  },
  customer: {
    en: [['describe','explain'], 'the last step before the error'],
    fr: [['décrire','préciser'], 'la dernière étape avant le message'],
  },
  general: {
    en: [['choose', 'identify'], 'one concrete example'],
    fr: [['sélectionner', 'identifier'], 'un exemple concret'],
  },
}

const familyTopics: Partial<Record<Context,Context>> = {admissions:'family',website:'visit',teaching:'homework'}
const staffTopics: Partial<Record<Context,Context>> = {admissions:'staff',website:'maintain',workshop:'workshopHost'}
const customerTopics: Partial<Record<Context,Context>> = {support:'customer'}
const noTopics: Partial<Record<Context,Context>> = {}

export type Sentence = { role: Goal; text: string; verb: string }
const byGoal: Record<Goal, Goal[]> = {
  guide: ['guide', 'explain', 'invite'],
  invite: ['invite', 'guide', 'explain'],
  explain: ['explain', 'guide', 'invite'],
}

// Only known imperative forms may be emitted. Check both the lemma and
// its actual form against the host dictionary before offering the sentence.
const plural = new Map([['lire','lisez'],['relire','relisez'],['décrire','décrivez']])
function realise(lang: Language, role: Goal, verb: string, object: string) {
  const upper = (s: string) => s[0].toUpperCase() + s.slice(1)
  if (lang === 'en') {
    if (role === 'guide') return upper(verb) + ' ' + object + '.'
    if (role === 'explain') return 'How would you ' + verb + ' ' + object + '?'
    return 'Could we ' + verb + ' ' + object + ' together?'
  }
  const imperative = plural.get(verb) ?? (verb.endsWith('er') ? verb.slice(0, -2)+'ez' : '')
  if (!imperative) return ''
  if (role === 'guide') return upper(imperative) + ' ' + object + '.'
  if (role === 'explain') return 'Comment ' + verb + ' ' + object + ' ?'
  return 'Pourrions-nous ' + verb + ' ' + object + ' ensemble ?'
}

// The host lends a language index. No files, imports of the host or implicit
// loading. Return options only. Never write the action or touch locked text.
export function sentences(brief: Brief, bank: Pick<Speller, 'has'>, seed = 0): Sentence[] {
  if (!brief.topic.trim()) return []
  const context = (explain(brief).domain ?? 'general') as Context
  const reader = readerFor(brief.audience)
  const view = (reader==='family' ? familyTopics : reader==='staff' ? staffTopics : reader==='customer' ? customerTopics : noTopics)[context] ?? context
  const [verbs, object] = frames[view][brief.lang]
  const picks: Sentence[] = []
  for (const role of byGoal[brief.goal]) {
    for (let i = 0; i < verbs.length; i++) {
      const verb = verbs[(Math.abs(Math.trunc(seed)) + picks.length + i) % verbs.length]
      const direct = realise(brief.lang, role, verb, object)
      const text = !direct || role!=='guide' || brief.tone==='direct' ? direct :
        brief.tone==='formal' ? (brief.lang==='fr'?'Veuillez ':'Please ')+verb+' '+object+'.' :
        brief.lang==='fr'?'Et si vous commenciez par '+verb+' '+object+' ?':'Why not start with one step? '+direct
      const words = text.match(/\p{L}+(?:['’]\p{L}+)*/gu)
      if (words && bank.has(verb) && words.every(w => bank.has(w))) {
        picks.push({ role, verb, text })
        break
      }
    }
  }
  return picks
}
