// The same device-local list is used by Projects and the Drive backup pilot.
// Project files, revision history, folder entries and scheduled jobs are untouched.
export function readTrash(workspace: string): string[] | undefined {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(workspace + '.trash') ?? '[]')
    if (Array.isArray(raw) && raw.every(id => typeof id === 'string')) return [...new Set<string>(raw)]
  } catch { /* Storage can be unavailable in private mode. */ }
}

export function updateTrash(workspace: string, id: string, restore: boolean) {
  const current = readTrash(workspace)
  // Never overwrite an unreadable existing list, or claim a quota failure succeeded.
  if (!current) return
  const next = current.filter(key => key !== id)
  if (!restore) next.push(id)
  try {
    localStorage.setItem(workspace + '.trash', JSON.stringify(next))
    return next
  } catch { /* Caller shows an actionable message. */ }
}
