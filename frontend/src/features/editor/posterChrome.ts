import type { ProjectContentType } from '../projects/model.ts'

// Compact defaults belong only to the explicitly defined desktop Poster
// Maker. Legacy posts, other editors and mobile preserve their controls.
export function compactPosterChrome(kind:ProjectContentType|undefined,mockup:boolean,desktop:boolean) {
  return desktop && kind==='poster' && !mockup
}
export function stageIcons(preference:string|null,compactDefault:boolean) {
  return preference==='hidden' ? true : preference==='visible' ? false : compactDefault
}
