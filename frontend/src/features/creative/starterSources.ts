import type { Starter } from './official'
import type { Locale } from '../projects/model'
import proofFocus from './posterProofFocus.json'
const focusByProof:Readonly<Record<string,{x:string;y:string}>>=proofFocus
export const staticProofFocus=(id:string,locale:Locale)=>focusByProof[id+'-'+locale]
const descriptors = import.meta.glob<Starter>('../../../../assets/builtin/starters/*/*/manifest.json', {
  import: 'default',
  eager: true,
})
const payloads = import.meta.glob<string>(
  [
    '../../../../assets/builtin/starters/*/*/*.json',
    '!../../../../assets/builtin/starters/*/*/manifest.json',
  ],
  { query: '?raw', import: 'default' },
)
const proofs = import.meta.glob<string>('./posterProofs/*.webp', { import: 'default', eager: true })
export const entries = Object.entries(descriptors).map(([path, m]) => ({
  m,
  source: (locale: Locale) => payloads[path.slice(0, -13) + m.documents[locale]](),
  proof: (locale: Locale) => proofs['./posterProofs/' + m.id + '-' + locale + '.webp'],
}))
export const sharedPosters = new Set(
  entries
    .filter((e) => e.m.id.startsWith('showcase-'))
    .map((e) => e.m.id.replace(/^showcase-/, 'verso.starter.')),
)
