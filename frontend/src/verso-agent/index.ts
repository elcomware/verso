// Verso Agent v1. Only this file is public. The editor owns all side effects.
import { analyse, explain, headings, compose, wordCount } from './engine.ts'
import { start, vote, defaults, maxCount, size, source, check, build, validState } from './campaign.ts'
import { context, reviewSentence } from './reference.ts'
import { suggestions, selectPoint, replacePoints } from './points.ts'
import { sentences } from './sentences.ts'
import { advance } from './workflow.ts'

export type * from './types.ts'
export type * from './reference.ts'
export type * from './contract.ts'
export type * from './modes.ts'
export type { Sentence } from './sentences.ts'
export type { Speller } from './spelling.ts'
export { createSpeller, spellerFromRows } from './spelling.ts'
export { modeDecision } from './modes.ts'
export { editorialPlan } from './editorial.ts'
export { formats, platforms } from './types.ts'
export { categories, statuses, maxPoints, libraryPoints, pointKey, searchPoints, suggestions,
  selectPoint, replacePoints, unavailablePoints, affectedLocks, approvalIssue } from './points.ts'
export { angles } from './campaign.ts'

import type { AgentV1 } from './contract.ts'
import { modeDecision } from './modes.ts'

export const versoAgent: AgentV1 = Object.freeze({
  version: 1, mode: 'none', modeDecision, sentences, context, reviewSentence, start, analyse, explain, headings, advance, build,
  check, validState, vote, defaults, maxCount, size, source, suggestions, selectPoint, replacePoints,
})

// Named imports also support small adapters and focused tests.
export { start, analyse, explain, headings, advance, build, check, validState, vote, defaults,
  maxCount, size, source, compose, wordCount }
