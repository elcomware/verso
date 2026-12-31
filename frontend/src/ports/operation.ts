// A generation is never reused, even when a user switches A → B → A.
export function operations() {
  let generation = 0
  return {
    invalidate() {
      generation++
    },
    begin(mode: 'replace' | 'observe' = 'replace') {
      // A passive probe must respect context changes without cancelling an
      // existing user action, such as the mobile system file picker.
      const token = mode === 'observe' ? generation : ++generation
      return () => {
        if (generation !== token)
          throw new DOMException('Context changed / Contexte modifié', 'AbortError')
      }
    },
  }
}
export async function undoStaged(undo: Array<() => Promise<unknown>>, cause: unknown): Promise<never> {
  const results = await Promise.allSettled(undo.reverse().map(async (remove) => remove()))
  const failed = results.filter((r) => r.status === 'rejected')
  if (failed.length)
    throw new AggregateError(
      [cause, ...failed.map((r) => r.reason)],
      'Recovery incomplete. Keep the original, check storage and retry as a new copy. / Récupération incomplète. Conservez l’original, vérifiez le stockage et réessayez avec une copie.',
    )
  throw cause
}
