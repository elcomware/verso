import type { Limits, Step, Problem, Campaign } from './contract.ts'
// The host supplies entitlements. The agent has no access to accounts or the UI.
import { approvalIssue } from './points.ts'
import { analyse } from './engine.ts'
import { build, check, defaults, source, vote } from './campaign.ts'
import { formats, type Kind } from './types.ts'

// Transitions stop at Review. Only an explicit host action can open an editor.
// There is no operation here that queues, posts, searches or saves a project.
export function advance(s: Campaign, limits: Limits): Step {
  const fr = limits.language === 'fr'
  const fail = (code: Problem, en: string, french: string): Step =>
    ({ ok: false, code, message: fr ? french : en })
  const approval = approvalIssue(s, fr)
  if (approval) return { ok: false, code:'approval-required', message:approval }
  const warnings: Partial<Record<Kind, string>> = {}
  const next = (patch: Partial<Campaign> = {}): Step =>
    ({ ok: true, state: { ...s, ...patch, stage: s.stage + 1 }, warnings })
  const allowed = (k: Kind) => formats.includes(k) && limits.available.includes(k)
  if (s.stage === 0) {
    const brief = { ...s.brief, topic: s.brief.topic.trim(),
      facts: [...new Set(s.brief.facts.map(n => n.trim()).filter(Boolean))] }
    if (!brief.topic) return fail('topic-required', 'Enter a topic to begin.', 'Indiquez un sujet pour commencer.')
    const stats = analyse(brief)
    if (!stats.recognised && !brief.facts.length)
      return fail('fact-required', 'Add one key point to guide this topic.', 'Ajoutez un point essentiel pour préciser ce sujet.')
    const chosen = (s.chosen.length ? s.chosen : stats.kinds).filter(allowed)
    if (!s.chosen.length) brief.goal = stats.goals[0]
    return next({ brief, chosen, active: chosen.includes(s.active) ? s.active : chosen[0] ?? 'post' })
  }
  if (!s.chosen.length)
    return fail('format-required', 'Choose at least one format.', 'Sélectionnez au moins un format.')
  if (!s.chosen.every(allowed) || !s.chosen.includes(s.active))
    return fail('unavailable', 'Check the available formats.', 'Vérifiez les formats disponibles.')
  if (s.stage === 1) return next()
  if (s.stage === 2) {
    if (!s.title.trim())
      return fail('title-required', 'Select a headline or write your own.', 'Choisissez ou rédigez un titre.')
    if (!s.title.trim().includes(s.keep.trim()))
      return fail('phrase-required', 'Include the words to keep in the headline.', 'Insérez les mots à conserver dans le titre.')
    const variants = { ...s.variants }
    const already = s.chosen.some(k => variants[k]?.source === source(s))
    for (const k of s.chosen) {
      // Changing an earlier answer must not erase edits or locks.
      if (variants[k]) continue
      const { count, budget } = defaults(k, limits.pages)
      const result = build(s, k, count, budget, limits.pages, fr)
      if (result.ok) variants[k] = result.draft
      else warnings[k] = result.error
    }
    const prefs = !already && s.angle && Object.keys(warnings).length < s.chosen.length
      ? vote(s.prefs, s.angle, 1) : s.prefs
    return next({ variants, prefs })
  }
  if (s.stage === 3) {
    const active = s.variants[s.active]
    if (!active || active.source !== source(s))
      return fail('draft-pending', 'Apply your changes to this draft first.', 'Appliquez les modifications au brouillon.')
    const issue = check(active, s.active, limits.pages, fr)
    if (issue) return { ok: false, code: 'limits', message: issue }
    return next()
  }
  return fail('in-review', 'Review the draft in the editor.', 'Vérifiez le brouillon dans l’éditeur.')
}
