// Verso Agent v1. Only this file is public. The editor owns all side effects.
import { analyse, explain, headings, compose, wordCount } from './engine.ts'
import { start, vote, defaults, maxCount, size, source, check, build, validState } from './campaign.ts'
import { advance } from './workflow.ts'

export type * from './types.ts'
export type * from './contract.ts'
export type * from './modes.ts'
export { modeDecision } from './modes.ts'
export { formats, platforms } from './types.ts'
export { angles } from './campaign.ts'

import type { AgentV1 } from './contract.ts'
import { modeDecision } from './modes.ts'

export const versoAgent: AgentV1 = Object.freeze({
  version: 1, mode: 'none', modeDecision, start, analyse, explain, headings, advance, build,
  check, validState, vote, defaults, maxCount, size, source,
})

// Named imports also support small adapters and focused tests.
export { start, analyse, explain, headings, advance, build, check, validState, vote, defaults,
  maxCount, size, source, compose, wordCount }
