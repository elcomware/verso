// A dictionary can validate spellings, but it cannot say which verbs make
// sense with a particular object. The editorial layer supplies those pairs.
import type { Brief, Goal, Language } from './types.ts'
import type { Topic } from './lexicon.ts'
import type { Speller } from './spelling.ts'
import { readerFor } from './reference.ts'
import { explain } from './engine.ts'

type Frame = [verbs: [string, string], object: string]
type Context = Topic['domain'] | 'customer' | 'general' | 'family' | 'staff' | 'visit' | 'maintain' | 'homework' | 'workshopHost'
type Action = [verb: string, object: string]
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

// Different actions for the same reader. Pair an approved verb with its own
// complement so a reroll can change the idea without mixing up the actors.
const alternatives: Record<Context, Record<Language, [Action, Action]>> = {
  admissions: {
    en: [['confirm', 'the application deadline'], ['identify', 'the documents that need a signature']],
    fr: [['confirmer', 'la date limite de dépôt'], ['repérer', 'les documents à signer']],
  },
  family: {
    en: [['keep', 'a copy of your completed application'], ['ask', 'the school how to track your application']],
    fr: [['garder', 'une copie de votre dossier complet'], ['demander', 'à l’école comment suivre votre dossier']],
  },
  staff: {
    en: [['list', 'the items missing from the application'], ['confirm', 'receipt of the application with the family']],
    fr: [['dresser', 'la liste des pièces manquantes'], ['confirmer', 'à la famille la réception du dossier']],
  },
  website: {
    en: [['find', 'the opening hours from the home page'], ['test', 'the menu with a keyboard']],
    fr: [['retrouver', 'les horaires depuis la page d’accueil'], ['tester', 'le menu avec un clavier']],
  },
  workflow: {
    en: [['identify', 'the person responsible for the next step'], ['locate', 'the first delay in the process']],
    fr: [['identifier', 'la personne responsable de la prochaine étape'], ['repérer', 'le premier retard dans le processus']],
  },
  brand: {
    en: [['compare', 'the colours on paper and on screen'], ['test', 'the contrast between the text and the background']],
    fr: [['comparer', 'les couleurs sur papier et à l’écran'], ['tester', 'le contraste entre le texte et le fond']],
  },
  teaching: {
    en: [['choose', 'a question that reveals how a student thinks'], ['identify', 'one skill to practise next']],
    fr: [['choisir', 'une question qui révèle le raisonnement de l’élève'], ['identifier', 'une compétence à travailler en priorité']],
  },
  workshop: {
    en: [['bring', 'an example from your own work'], ['choose', 'one idea to try after the workshop']],
    fr: [['apporter', 'un exemple tiré de votre travail'], ['choisir', 'une idée à essayer après la séance']],
  },
  visit: {
    en: [['find', 'the school calendar on your phone'], ['check', 'how to contact the school through its website']],
    fr: [['retrouver', 'le calendrier scolaire sur votre téléphone'], ['vérifier', 'comment joindre l’école depuis son site']],
  },
  maintain: {
    en: [['check', 'the links on the school calendar'], ['test', 'the menu before publishing the page']],
    fr: [['vérifier', 'les liens du calendrier scolaire'], ['tester', 'le menu avant de publier la page']],
  },
  homework: {
    en: [['ask', 'your child to explain the first step'], ['compare', 'two ways to solve the same problem']],
    fr: [['demander', 'à votre enfant de décrire la première étape'], ['comparer', 'deux façons de résoudre le même problème']],
  },
  workshopHost: {
    en: [['choose', 'a short exercise for the group'], ['reserve', 'time for questions at the end']],
    fr: [['choisir', 'un exercice court pour le groupe'], ['réserver', 'du temps pour les questions à la fin']],
  },
  funding: {
    en: [['match', 'each expense to a project activity'], ['check', 'the budget against the funding criteria']],
    fr: [['associer', 'chaque dépense à une activité du projet'], ['comparer', 'le budget aux critères de financement']],
  },
  handover: {
    en: [['confirm', 'who will take over each task'], ['list', 'the decisions that still need approval']],
    fr: [['confirmer', 'qui prendra la relève pour chaque tâche'], ['dresser', 'la liste des décisions à valider']],
  },
  support: {
    en: [['ask', 'which step caused the problem'], ['check', 'that the proposed solution works']],
    fr: [['demander', 'à quelle étape le problème est apparu'], ['vérifier', 'que la solution proposée fonctionne']],
  },
  customer: {
    en: [['explain', 'what you expected to happen'], ['note', 'when the problem first appeared']],
    fr: [['expliquer', 'le résultat que vous attendiez'], ['noter', 'le moment où le problème est apparu']],
  },
  general: {
    en: [['describe', 'the first step in your own words'], ['compare', 'two possible approaches']],
    fr: [['décrire', 'la première étape avec vos propres mots'], ['comparer', 'deux approches possibles']],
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
const plural = new Map([['lire','lisez'],['relire','relisez'],['décrire','décrivez'],['choisir','choisissez']])
function realise(lang: Language, role: Goal, verb: string, object: string, tone: Brief['tone']) {
  const upper = (s: string) => s[0].toUpperCase() + s.slice(1)
  if (lang === 'en') {
    const phrase = verb + ' ' + object
    if (role === 'guide') {
      if (tone === 'formal') return 'Please ' + phrase + '.'
      if (tone === 'warm') return 'You could ' + phrase + '.'
      return upper(phrase) + '.'
    }
    if (role === 'invite' && (tone !== 'direct' || /\byour\b/.test(object))) return 'Would you like to ' + phrase + '?'
    if (role === 'explain') return 'How would you ' + verb + ' ' + object + '?'
    return 'Could we ' + verb + ' ' + object + ' together?'
  }
  const imperative = plural.get(verb) ?? (verb.endsWith('er') ? verb.slice(0, -2)+'ez' : '')
  if (!imperative) return ''
  if (role === 'guide') {
    if (tone === 'formal') return 'Veuillez ' + verb + ' ' + object + '.'
    if (tone === 'warm') return 'Vous pourriez ' + verb + ' ' + object + '.'
    return upper(imperative) + ' ' + object + '.'
  }
  if (role === 'invite' && (tone !== 'direct' || /\b(?:votre|vos)\b/.test(object))) return 'Souhaitez-vous ' + verb + ' ' + object + ' ?'
  if (role === 'explain') return 'Comment ' + verb + ' ' + object + ' ?'
  return 'Pourrions-nous ' + verb + ' ' + object + ' ?'
}

// The host lends a language index. No files, imports of the host or implicit
// loading. Return options only. Never write the action or touch locked text.
export function sentences(brief: Brief, bank: Pick<Speller, 'has'>, seed = 0): Sentence[] {
  if (!brief.topic.trim()) return []
  const context = (explain(brief).domain ?? 'general') as Context
  const reader = readerFor(brief.audience)
  const view = (reader==='family' ? familyTopics : reader==='staff' ? staffTopics : reader==='customer' ? customerTopics : noTopics)[context] ?? context
  const [verbs, object] = frames[view][brief.lang]
  // Offer three different actions per request. Revisit the first action
  // with its second verb only after the author has seen the other two.
  const [second, third] = alternatives[view][brief.lang]
  const choices: Action[] = [[verbs[0], object], second, third, [verbs[1], object]]
  const offset = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % choices.length : 0
  const picks: Sentence[] = []
  const used = new Set<string>()
  for (const role of byGoal[brief.goal]) {
    let fallback: Sentence | undefined
    for (let i = 0; i < choices.length; i++) {
      const [verb, complement] = choices[(offset + picks.length + i) % choices.length]
      const text = realise(brief.lang, role, verb, complement, brief.tone)
      const words = text.match(/\p{L}+(?:['’]\p{L}+)*/gu)
      if (words && bank.has(verb) && words.every(w => bank.has(w))) {
        if (used.has(complement)) {
          fallback ??= { role, verb, text }
          continue
        }
        used.add(complement)
        fallback = { role, verb, text }
        break
      }
    }
    // A limited host dictionary may support only one complete action.
    if (fallback) picks.push(fallback)
  }
  return picks
}
