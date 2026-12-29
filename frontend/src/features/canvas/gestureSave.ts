// One editor per window. A preview changes the pixels but does not edit the
// document until release. Avoid serialising the previous document mid-drag.
const live = new Set<symbol>()

export function beginPreview() {
  const token = Symbol()
  live.add(token)
  return () => { live.delete(token) }
}

export function scheduleAutosave(save: () => Promise<void>) {
  function due() {
    // A successful drop schedules a fresh save through the project effect.
    // A cancellation leaves the old edit pending, so retain its timer.
    if (live.size) timer = setTimeout(due, 125)
    else void save().catch(() => {})
  }
  let timer = setTimeout(due, 650)
  return () => clearTimeout(timer)
}
