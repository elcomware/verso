// Cover positions have integer-percent constraints. Empty/invalid drafts
// are not a request to set zero; preserve the original blur behavior.
export function coverNumberDraft(draft:string|undefined,current:number,min:number,max:number) {
  if(draft===undefined||!draft.trim()||!Number.isFinite(Number(draft)))return current
  return Math.max(min,Math.min(max,Math.round(Number(draft))))
}

// The shared RepeatStepButton supplies a token only during each synchronous
// tick. Every new hold or ordinary edit starts a distinct cover undo entry.
export function coverNumericCheckpoint(previous:symbol|undefined,group:symbol|undefined) {
  return {save:!group||group!==previous,group}
}
