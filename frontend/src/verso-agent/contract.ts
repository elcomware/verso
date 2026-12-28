// Verso Agent v1 data and operations. All inputs are plain values.
// The caller owns the state. The agent never keeps a reference between calls.
import type { Angle, Brief, Copy, Goal, Heading, Kind, Language, Platform } from './types.ts'
import type { Context, Finding, Scope } from './reference.ts'
import type { sentences } from './sentences.ts'
import type { ModeDecision, ModeReport } from './modes.ts'

export type Variant={
  copy:Copy
  count:number
  budget:number
  source:string
  seed:number
  captionLocked:boolean
}
export type Preferences={learn:boolean;weights:Partial<Record<Angle,number>>;facts:{lang:Language;text:string;source?:string}[]}
export type Campaign={
  version:1
  brief:Brief
  title:string
  angle?:Angle
  keep:string
  seed:number
  platform:Platform
  chosen:Kind[]
  active:Kind
  variants:Partial<Record<Kind,Variant>>
  prefs:Preferences
  cover?:{id:string;alt:string}
  stage:number
}


export type HeadingOptions = {
  keep?: string; seed?: number; weights?: Partial<Record<Angle,number>>; exclude?: string[]
  style?: 'shorter' | 'formal' | 'direct'; before?: string
}


export type Limits = {
  available: readonly Kind[]
  pages: number
  language: Language
}

export type Problem =
  | 'topic-required' | 'fact-required' | 'format-required' | 'unavailable'
  | 'title-required' | 'phrase-required' | 'draft-pending' | 'limits' | 'in-review'

export type Step =
  | { ok: false; code: Problem; message: string }
  | { ok: true; state: Campaign; warnings: Partial<Record<Kind, string>> }

export type Analysis = {
  subject: string
  audience: string
  recognised: boolean
  kinds: Kind[]
  goals: Goal[]
  keywords: string[]
}

export type DraftResult = { ok: true; draft: Variant } | { ok: false; error: string }

export type Explanation = {
  domain: string | null
  cues: string[]
  points: number
  alternatives: { domain:string; subject:string; cues:string[]; points:number }[]
  ranking: { angle: Angle; score: number }[]
}

export interface AgentV1 {
  readonly version: 1
  readonly mode: 'none'
  modeDecision(report?: ModeReport): ModeDecision
  start(language: Language, preferences?: Preferences): Campaign
  context(brief: Brief, format: Kind, scope: Scope, destination?:Platform): Context
  reviewSentence(text: string, plan: Context, protectedWords?: readonly string[]): Finding[]
  readonly sentences: typeof sentences
  analyse(brief: Brief): Analysis
  explain(brief: Brief, weights?: HeadingOptions['weights']): Explanation
  headings(brief: Brief, options?: HeadingOptions): Heading[]
  advance(state: Campaign, limits: Limits): Step
  build(state: Campaign, format: Kind, count: number, budget: number, pages: number,
    french: boolean, options?: { one?: number; renew?: boolean }): DraftResult
  check(variant: Variant, format: Kind, pages: number, french: boolean): string
  validState(raw: unknown): raw is Campaign
  vote(preferences: Preferences, angle: Angle, amount: number): Preferences
  defaults(format: Kind, pages: number): { count: number; budget: number }
  maxCount(format: Kind, pages: number): number
  size(copy: Copy): number
  source(state: Campaign): string
}
