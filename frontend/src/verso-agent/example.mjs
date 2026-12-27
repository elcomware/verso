// Run with Node 24. This is a separate consumer of the versioned public contract.
import { versoAgent as agent } from './index.ts'

const limits = { available: ['post', 'carousel'], pages: 5, language: 'en' }
function next(state) {
  const reply = agent.advance(state, limits)
  if (!reply.ok) throw Error(reply.message)
  if (Object.keys(reply.warnings).length) throw Error(JSON.stringify(reply.warnings))
  return reply.state
}

const blank = agent.start('en')
const brief = {
  ...blank.brief,
  topic: 'School admissions, parents, duplicate document requests',
  facts: ['Send each family a checklist before asking for documents.'],
}
const suggested = next({ ...blank, brief })
const formats = next({ ...suggested, chosen: ['carousel', 'post'], active: 'carousel' })
const keep = 'parents'
const options = agent.headings(formats.brief, { keep })
const drafts = next({ ...formats, ...options[0], keep })
const carousel = structuredClone(drafts.variants.carousel)
carousel.copy.sections[0].locked = true
const approved = { ...drafts, variants: { ...drafts.variants, carousel } }

// Replace only the second section. An impossible limit must preserve the draft.
const edit = agent.build(approved, 'carousel', 4, 110, limits.pages, false, { one: 1, renew: true })
if (!edit.ok) throw Error(edit.error)
const blocked = agent.build(approved, 'carousel', 4, 5, limits.pages, false)
if (blocked.ok) throw Error('The five-word limit should fail.')
const review = next({ ...approved, variants: { ...approved.variants, carousel: edit.draft } })

console.log(JSON.stringify({
  version: agent.version,
  mode: agent.mode,
  match: agent.explain(formats.brief),
  suggestions: agent.analyse(brief).kinds,
  options,
  before: carousel.copy.sections[1],
  after: edit.draft.copy.sections[1],
  locked: edit.draft.copy.sections[0],
  rejected: blocked.error,
  words: agent.size(edit.draft.copy),
  stage: review.stage,
  drafts: Object.keys(review.variants),
  output: review.variants.carousel.copy,
}, null, 2))
