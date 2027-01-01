import { requester } from './practice.ts'
import { editorialPlan,evidenceHeading,guidanceHeading,evidenceGaps } from './editorial.ts'
import { readerFor } from './reference.ts'
import type { HeadingOptions } from './contract.ts'
// Local, deterministic composition. Only the topic is indexed. Original facts,
// user edits, titles and actions are never case-folded, stitched or truncated.
import { topics, familyView, schoolWeb, type Card, type Voice } from './lexicon.ts'
import type { Angle, Brief, Copy, Goal, Heading, Kind, Request, Section } from './types.ts'

export const wordCount = (text: string) => text.match(/\S+/gu)?.length ?? 0
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const tokens = (s: string) => s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
const normal = (s: string) => tokens(fold(s)).join(' ')
const ignore = new Set(('the for this how what our their that and with about from you your are can for why want write ' +
  'pour aux les des une sur par nos vos est que qui avec dans comment quoi mon son mes notre leur vous je nous').split(' '))

const catalogue = topics.map(topic => ({topic, cues: [...new Set(topic.cues.map(normal))]}))
function rank(brief:Brief) {
  const text = ' ' + normal(brief.literal ? '' : brief.topic) + ' '
  const alternatives = catalogue.flatMap(({topic,cues})=>{
    const hits = cues.filter(cue => text.includes(' ' + cue + ' '))
    if (!hits.length) return []
    // Distinct whole phrases matter more than isolated words. Repeating a
    // keyword cannot force a match. Only present candidates can be selected.
    const points = hits.reduce((n,cue)=>n+(cue.includes(' ')?3:1),0)
    return [{topic,points,hits}]
  }).sort((a,b)=>b.points-a.points)
  const chosen = alternatives.find(a=>a.topic.domain===brief.focus)
  const top = alternatives[0]
  const winner = chosen ?? (top?.points===alternatives[1]?.points ? undefined : top)
  return {best:winner?.topic, score:winner?.points??0, matched:winner?.hits??[], alternatives}
}

function profile(brief: Brief) {
  return rank(brief).best
}

// Explain the exact match and ranking used for the suggestions. This is a
// return value for the caller, never a telemetry event or a saved history.
export function explain(brief: Brief, weights: HeadingOptions['weights'] = {}) {
  const { best, score, matched, alternatives } = rank(brief)
  return {
    domain: best?.domain ?? null,
    cues: matched,
    points: score,
    alternatives: alternatives.map(({topic,hits,points})=>({
      domain:topic.domain, subject:voiceFor(brief,topic)!.subject, cues:hits, points,
    })),
    ranking: rankAngles(brief, weights),
  }
}

function voiceFor(brief: Brief, match = profile(brief)) {
  const {lang} = brief
  if (match?.domain === 'support' && readerFor(brief.audience) === 'customer') return requester[lang]
  if (match?.domain === 'admissions' && readerFor(brief.audience) === 'family') return familyView[lang]
  if (match?.domain === 'website' &&
      /\b(schools?|ecoles?|colleges?|lycees?|scolaire|scolaires)\b/.test(normal(brief.topic))) return schoolWeb[lang]
  return match?.[lang]
}

export function analyse(brief: Brief) {
  const match = profile(brief)
  const voice = voiceFor(brief,match)
  const keywords = new Map<string,string>()
  for (const word of tokens(brief.topic)) {
    const key = fold(word)
    if (key.length > 2 && !ignore.has(key) && !keywords.has(key)) keywords.set(key, word)
    if (keywords.size === 6) break
  }
  const topic = brief.topic.trim().split(/[,;|\n]/)[0].trim().replace(/[.!?]+$/u, '')
  const keyPhrase = [...keywords.values()].slice(0,3).join(' ')
  const subject = voice?.subject ?? (topic.length <= 56 && topic ? topic : keyPhrase || tokens(brief.topic).slice(0,3).join(' '))
  const kinds: Kind[] = match?.kinds.slice() ?? (brief.facts.length >= 3 ? ['carousel','article'] : ['post','carousel'])
  const goals: Goal[] = ['explain','guide','invite']
  const first = match?.goal ?? 'explain'
  return {
    subject, audience: brief.audience.trim() || voice?.audience || '', recognised: !!match, kinds,
    goals: [first, ...goals.filter(goal => goal !== first)], keywords: [...keywords.values()],
  }
}

const order: Record<Goal, Angle[]> = {
  explain: ['question','problem','contrast','benefit','steps','advice'],
  guide: ['steps','advice','benefit','question','problem','contrast'],
  invite: ['benefit','question','advice','steps','problem','contrast'],
}

// Use a different editorial register for a revision. A short headline must
// still be a complete candidate, never a slice of a longer one.
function revision(style: HeadingOptions['style'], s: string, fr: boolean, voice?: Voice): Record<Angle,string[]> | undefined {
  if (style === 'formal') return fr ? {
    question: [s + ' · Quels critères retenir ?', s + ' · Quels enjeux pour les équipes ?'],
    problem: [s + ' · Points de vigilance', s + ' · Difficultés à examiner'],
    benefit: [s + ' · Pistes d’amélioration', s + ' · Objectifs prioritaires'],
    steps: [s + ' · Guide de mise en œuvre', s + ' · Méthode de travail'],
    contrast: [s + ' · Analyse comparative', s + ' · Situation actuelle et perspectives'],
    advice: [s + ' · Recommandations pratiques', s + ' · Éléments à prendre en compte'],
  } : {
    question: [s + ' · Which criteria matter?', s + ' · What should teams consider?'],
    problem: [s + ' · Areas for review', s + ' · Potential barriers'],
    benefit: [s + ' · Opportunities for improvement', s + ' · Priorities for action'],
    steps: [s + ' · Practical guidance', s + ' · An implementation guide'],
    contrast: [s + ' · A comparative review', s + ' · Current practice and future options'],
    advice: [s + ' · Recommendations for teams', s + ' · Key considerations'],
  }
  if (style === 'direct') return fr ? {
    question: [voice?.closing[0] ?? s + ' · Que faire maintenant ?', s + ' · Qui décide ?'],
    problem: [s + ' · Repérez le blocage', s + ' · Posez la question difficile'],
    benefit: [s + ' · Simplifiez la première étape', s + ' · Choisissez une priorité'],
    steps: [voice?.cards[0][1] ?? s + ' · Commencez ici', s + ' · Faites un premier essai'],
    contrast: [s + ' · Comparez les deux approches', s + ' · Passez à l’action'],
    advice: [voice?.closing[1] ?? s + ' · Essayez cette méthode', s + ' · Testez une idée'],
  } : {
    question: [voice?.closing[0] ?? s + ' · What can you do today?', s + ' · Who decides?'],
    problem: [s + ' · Find the sticking point', s + ' · Ask the difficult question'],
    benefit: [s + ' · Simplify the first step', s + ' · Choose one priority'],
    steps: [voice?.cards[0][1] ?? s + ' · Start here', s + ' · Take the first step'],
    contrast: [s + ' · Compare the two approaches', s + ' · Put the idea to work'],
    advice: [voice?.closing[1] ?? s + ' · Try this approach', s + ' · Test one idea'],
  }
  if (style === 'shorter') return {
    question: [s + (fr ? ' · Et après ?' : ' · What next?'), s + (fr ? ' ?' : '?')],
    problem: [s + (fr ? ' · Les obstacles' : ' · Obstacles'), s + (fr ? ' · Les limites' : ' · Limits')],
    benefit: [s + (fr ? ' en bref' : ' made simple'), s + (fr ? ' · Les atouts' : ' · Benefits')],
    steps: [s, s + (fr ? ' · Le guide' : ' · The guide')],
    contrast: [s + (fr ? ' · Deux pistes' : ' · Two options'), s + (fr ? ' · Les choix' : ' · Choices')],
    advice: [voice?.cards[0][0] ?? s + (fr ? ' · Conseils' : ' · Tips'),s + (fr ? ' · Conseils' : ' · Tips')],
  }
}

function rankAngles(brief: Brief, weights: HeadingOptions['weights'] = {}) {
  const preference = brief.tone==='warm' ? 'question' : brief.tone==='formal' ? 'steps' : undefined
  return order[brief.goal].map((angle, priority) => ({
    angle, score: (weights[angle] ?? 0) * 10 - priority + (angle===preference?3.5:0),
  })).sort((a, b) => b.score - a.score)
}

export function headings(brief: Brief, options: HeadingOptions = {}): Heading[] {
  const fr = brief.lang === 'fr'
  const voice = voiceFor(brief)
  const {subject} = analyse(brief)
  if (!subject) return []
  const keep = options.keep?.trim() ?? ''
  const s = keep && !subject.includes(keep) ? keep : subject
  const audience = brief.audience.trim()
  const prefix = audience ? audience + ' · ' : ''
  const quoted = fr ? '« ' + s + ' »' : '“' + s + '”'
  // The second set uses a practical question or action from the same
  // editorial topic. Phrase-led alternatives keep exact user spelling.
  const alt: Record<Angle,string[]> = fr ? {
    question: [voice?.closing[0] ?? s + ' · Par où commencer ?', 'Que signifie ' + quoted + ' pour vous ?', s + ' · Quelles questions poser ?'],
    problem: [s + ' · Les points de blocage', 'Ce qui reste à vérifier sur le sujet ' + quoted, s + ' · Où se situe la difficulté ?'],
    benefit: [s + ' · Ce qui peut changer', 'Comment aborder le sujet ' + quoted + ' simplement', s + ' · Faciliter le premier pas'],
    steps: [prefix + s + ' en pratique', s + ' étape par étape', 'Un guide pour comprendre ' + quoted],
    contrast: [s + ' · Avant et après', s + ' · De la théorie à la pratique', s + ' · Du constat à l’action'],
    advice: [voice?.closing[1] ?? s + ' · Un conseil à essayer', s + ' · À vérifier avant de commencer', s + ' · Un premier pas concret'],
  } : {
    question: [voice?.closing[0] ?? s + ' · Where do you start?', 'What does ' + quoted + ' mean to you?', s + ' · What should you ask?'],
    problem: [s + ' · Where things get stuck', 'The questions behind ' + quoted, s + ' · What gets in the way?'],
    benefit: [s + ' · What could change', 'A simpler way to approach ' + quoted, s + ' · Making the first step easier'],
    steps: [prefix + s + ' in practice', s + ' step by step', 'A practical guide to ' + quoted],
    contrast: [s + ' · Before and after', s + ' · From theory to practice', s + ' · From a question to a decision'],
    advice: [voice?.closing[1] ?? s + ' · One idea to try', s + ' · What to check before you start', s + ' · A practical first step'],
  }
  // A retained phrase is a literal constraint. For the admissions example,
  // “parents” has a useful grammatical role in its own right.
  if (keep === 'parents' && profile(brief)?.domain === 'admissions') {
    alt.steps.unshift(fr ? 'Les inscriptions scolaires vues par les parents' : 'A school admissions checklist for parents')
    alt.question.unshift(fr ? 'Que voient les parents après un envoi ?' : 'What do parents see after they submit a file?')
    alt.problem.unshift(fr ? 'Une pièce déjà fournie par les parents' : 'When parents get a second request')
    alt.contrast.unshift(fr ? 'Ce que l’école reçoit et ce que les parents voient' : 'What parents send and what schools receive')
    alt.benefit.unshift(fr ? 'Aider les parents à suivre leur dossier' : 'Help parents track their application')
    alt.advice.unshift(fr ? 'Montrez aux parents les pièces reçues' : 'Show parents which documents arrived')
  }
  if (audience && !keep) {
    // Make the audience explicit in one option without turning every
    // headline into a salutation. Leave the original wording in the pool.
    alt.steps.unshift(subject + (fr ? ' · Guide pour ' : ' · A guide for ') + audience)
  }
  const before = options.before?.trim()
  const used = new Set(options.exclude?.map(normal))
  if (before) used.add(normal(before))
  const limit = options.style === 'shorter' && before ? Array.from(before).length : Infinity
  const custom = revision(options.style, s, fr, voice)
  const seed = Math.max(0, Math.floor(options.seed || 0))
  const ranked = rankAngles(brief, options.weights)
  const suggestions: Heading[] = []
  for (const {angle} of ranked) {
    const pool = (custom ?? alt)[angle]
    if (voice && !custom) pool.splice(angle === 'steps' && audience && !keep ? 1 : 0, 0, voice.titles[angle])
    for (let n = 0; n < pool.length; n++) {
      const title = pool[(n + seed) % pool.length]
      const key = normal(title)
      if (used.has(key) || Array.from(title).length >= limit || title.length > 106 || /\p{Cc}/u.test(title) || !title.includes(keep)) continue
      suggestions.push({angle,title})
      used.add(key)
      break
    }
  }
  return suggestions
}

function closing(brief: Brief, voice: Voice | undefined, seed: number): Section[] {
  const {lang,goal,tone} = brief
  const fr = lang === 'fr'
  const ask = goal === 'explain'
  const title = ask
    ? (fr ? ['À votre avis', 'Votre expérience'] : ['Your perspective', 'Over to you'])
    : goal === 'invite'
      ? (fr ? ['À vous de jouer', 'Participez'] : ['Join in', 'Take part'])
      : (fr ? ['À essayer', 'La suite'] : ['Try it this week', 'Next step'])
  if (tone === 'formal') title.unshift(fr ? 'Pour aller plus loin' : 'For consideration')
  if (tone === 'warm') title.unshift(fr ? 'Et vous ?' : 'What about you?')
  const [question, invitation] = voice?.closing ?? (fr
    ? ['Que souhaitez-vous savoir de plus ?', 'Partagez votre expérience.']
    : ['What else would you like to know?', 'Share your experience.'])
  const main = brief.action.trim() || (ask ? question : invitation)
  const other = ask ? invitation : question
  const section = { title: title[seed % title.length], body: main }
  if (brief.action.trim()) return [section]
  const alternate = {title: section.title, body: other}
  const ordered = seed % 2 ? [alternate, section] : [section, alternate]
  if (goal !== 'invite' && seed % 3 === 0 && tone !== 'formal') {
    const body = ask ? question + ' ' + invitation : invitation + ' ' + question
    ordered.unshift({...section, body})
  }
  return ordered
}

// A subject outside the catalogue uses the user's own material, with neutral
// questions to connect it. These questions assert no outcomes, dates or claims.
function neutralCards(fr: boolean): Card[] {
  return fr ? [
    ['Le point de départ', 'Quelle question se pose en premier ?', 'Que savez-vous déjà du sujet ?'],
    ['Les personnes concernées', 'Qui est directement concerné ?', 'Quels besoins faut-il prendre en compte ?'],
    ['Un cas concret', 'Où cette situation se présente-t-elle ?', 'Quel exemple vous vient à l’esprit ?'],
    ['Les possibilités', 'Quelles options méritent une étude ?', 'Que faudrait-il comparer avant de choisir ?'],
    ['Les limites', 'Quelles questions restent ouvertes ?', 'Que reste-t-il à vérifier ?'],
    ['La mise en pratique', 'Quelle idée pourriez-vous essayer ?', 'Avec qui pourriez-vous la tester ?'],
    ['Le bilan', 'Qu’avez-vous appris de cette expérience ?', 'Que feriez-vous autrement la prochaine fois ?'],
  ] : [
    ['The starting point', 'Which question comes up first?', 'What do you already know about the topic?'],
    ['Who is involved', 'Who is directly affected?', 'Whose needs should shape the decision?'],
    ['A concrete example', 'Where does this situation come up?', 'What example comes to mind?'],
    ['The options', 'Which options are worth exploring?', 'What would you compare before choosing?'],
    ['The limits', 'Which questions remain open?', 'What still needs checking?'],
    ['In practice', 'Which idea could you try?', 'Who could test it with you?'],
    ['Looking back', 'What have you learnt from the experience?', 'What would you change next time?'],
  ]
}

// Given a menu of complete alternatives for each section, reserve enough
// room for the shortest remaining choices before taking a preferred one.
function fit(menus: Section[][], budget: number) {
  const size = (s: Section) => wordCount(s.title) + wordCount(s.body)
  const minimum = menus.map(options => Math.min(...options.map(size)))
  const needed = minimum.reduce((sum,n) => sum + n, 0)
  let spare = Math.max(0, budget - needed)
  const sections = menus.map((options,i) => {
    const choice = options.find(s => size(s) <= minimum[i] + spare)!
    spare -= size(choice) - minimum[i]
    return {...choice}
  })
  return {sections,needed}
}

export function compose(request: Request): {copy: Copy; words: number; issues: string[]} {
  const {brief, kind, count, maxWords, title, locks = {}} = request
  const fr = brief.lang === 'fr'
  const say = (a: string,b: string) => fr ? b : a
  const issues: string[] = []
  const post = kind === 'post'
  const long = kind === 'article' || kind === 'book'
  const seed = Number.isSafeInteger(request.seed) && request.seed > 0 ? request.seed : 0
  const voice = voiceFor(brief)
  const editorial = editorialPlan(brief,kind,count)
  const facts = editorial.evidence.map(e=>e.text)
  if (!brief.topic.trim()) issues.push(say('Enter a subject.', 'Indiquez un sujet.'))
  else if (!voice && !facts.length)
    issues.push(say('Add one fact to ground this subject.', 'Ajoutez un fait pour préciser ce sujet.'))
  if (!title.trim() || title.length > 300 || /\p{Cc}/u.test(title))
    issues.push(say('Use a one-line title of up to 300 characters.', 'Choisissez un titre de 300 caractères maximum sur une ligne.'))
  if (!Number.isInteger(maxWords) || maxWords < 1 || maxWords > 5000)
    issues.push(say('Choose a word limit from 1 to 5,000.', 'Choisissez une limite entre 1 et 5 000 mots.'))
  if (!Number.isInteger(count) || (post ? count !== 1 : count < 2 || count > 8))
    issues.push(say('Check the number of sections.', 'Vérifiez le nombre de sections.'))
  if (Object.keys(locks).some(i => !Number.isInteger(+i) || +i < 0 || +i >= count))
    issues.push(say('Unlock the last sections before removing them.', 'Déverrouillez les dernières sections avant de les supprimer.'))
  if (issues.length) return {copy:{title,sections:[],caption:''},words:wordCount(title),issues}

  const cards = voice?.cards ?? (facts.length?evidenceGaps(brief,kind,count):neutralCards(fr))
  const close = closing(brief,voice,seed)
  const menus: Section[][] = []
  const content = post ? 1 : count - 1
  const topic = analyse(brief)
  const audience = brief.audience.trim()
  const compact = editorial.form==='label' || editorial.form==='spoken'
  for (let i = 0; i < count; i++) {
    if (Object.hasOwn(locks, i)) {
      menus.push([locks[i]])
      continue
    }
    if (i >= content) {
      menus.push(close)
      continue
    }
    const [heading, tip, example] = cards[!voice&&facts.length?Math.max(0,i-facts.length):i]
    // Explanatory scenes start with a concrete example rather than another
    // instruction; the existing guide keeps its practical first step.
    const exampleFirst=(seed%2===1)!==(brief.goal==='explain')
    const body = exampleFirst ? example : tip
    const second = exampleFirst ? tip : example
    const options: Section[] = []
    if (facts[i]) {
      // Exact evidence priority is authored order. Long documents retain all
      // remaining points in the last content section. For compressed formats
      // offer complete overflow passages to the budget solver; captions retain
      // every exact point independently, even where fewer can fit on the art.
      const label=evidenceHeading(kind,editorial.evidence[i].role,i,fr,topic.subject)
      if(long&&i===content-1)options.push({title:label,body:facts.slice(i).join('\n\n')})
      else {
        const extra=long?[]:editorial.evidence.filter((e,j)=>j>=content&&e.section===i).map(e=>e.text)
        for(let n=extra.length;n>=0;n--)options.push({title:label,body:[facts[i],...extra.slice(0,n)].join('\n\n')})
      }
    } else {
      const name=guidanceHeading(kind,heading,i,fr,!!facts.length,!!voice)
      const expanded = body + ' ' + second
      if (long || post || (brief.tone === 'warm' && !compact))
        options.push({title:name,body:expanded})
      options.push({title:name,body}, {title:name,body:second})
    }
    // A post has one content section. Include the CTA there, still allowing
    // a shorter approved variant to fit within the same word budget.
    menus.push(post ? options.flatMap(section => close.map(call =>
      ({...section, body:[...new Set([section.body,call.body])].join('\n\n')}))) : options)
  }
  const {sections,needed} = fit(menus, maxWords - wordCount(title))
  const words = wordCount(title) + sections.reduce((n,s) => n + wordCount(s.title) + wordCount(s.body),0)
  if (words > maxWords) {
    const min = needed + wordCount(title)
    issues.push(say('This draft needs at least ' + min + ' words. Raise the limit, shorten fixed text or remove a section.',
      'Il faut au moins ' + min + ' mots. Augmentez la limite, raccourcissez le texte fixe ou retirez une section.'))
  }
  // Stable, independent channel copy. Preserve extra points beyond the
  // requested section count, including when specific pages are locked.
  const audienceLine = (brief.tone === 'warm' ? say('A note for ','Un mot pour ') : say('For ','Pour ')) + audience
  const lines = [title]
  if (audience && !normal(title).includes(normal(audience))) lines.push(audienceLine)
  if (post) {
    const parts = sections[0].body.split('\n\n')
    lines.push(...parts.slice(0, -1), ...facts.filter(f => !parts.includes(f)), parts.at(-1)!)
  } else {
    lines.push(...(facts.length ? facts : [sections[0].body]), sections[count-1].body)
  }
  const caption = [...new Set(lines)].join('\n\n')
  if (caption.length > 4000) issues.push(say('Shorten the caption to 4,000 characters.', 'Limitez la légende à 4 000 caractères.'))
  if (sections.some(s=>!s.title.trim() || !s.body.trim() || s.title.length>300 || s.body.length>(long?16000:4000)))
    issues.push(say('Check the length of the fixed text.', 'Vérifiez la longueur du texte fixe.'))
  return {copy:{title,sections,caption},words,issues}
}
