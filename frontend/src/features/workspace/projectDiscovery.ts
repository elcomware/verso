export const normalized = (text:string) => text.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()

// Match every query word against recorded list metadata. No project body,
// remote lookup, synthetic owner or access inference is involved.
export function matchesMetadata(query:string,fields:readonly (string|undefined)[]) {
  const terms=normalized(query).split(/\s+/).filter(Boolean)
  if(!terms.length)return true
  const haystack=fields.flatMap(field=>field?[normalized(field)]:[])
  return terms.every(term=>haystack.some(field=>field.includes(term)))
}

export function compareSavedDates(a:string,b:string,oldestFirst:boolean) {
  const left=Date.parse(a), right=Date.parse(b)
  if(!Number.isFinite(left)||!Number.isFinite(right))return Number(Number.isFinite(right))-Number(Number.isFinite(left))
  return (right-left)*(oldestFirst?-1:1)
}
