// A held numeric control is one user gesture, not dozens of Undo entries.
// Expose its identity only during the synchronous update; other edits and
// asynchronous work never inherit a stale token.
let active: symbol | undefined

export function activeNumericGesture() {
  return active
}

export function withNumericGesture<T>(group: symbol | undefined, update: () => T): T {
  const previous = active
  active = group
  try {
    return update()
  } finally {
    active = previous
  }
}
