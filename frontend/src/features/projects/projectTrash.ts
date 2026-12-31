// The same device-local list is used by Projects and the Drive backup pilot.
// Project files, revision history, folder entries and scheduled jobs are untouched.
export function readTrash(workspace: string): string[] | undefined {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(workspace + '.trash') ?? '[]')
    if (Array.isArray(raw) && raw.every(id => typeof id === 'string')) return [...new Set<string>(raw)]
  } catch { /* Storage can be unavailable in private mode. */ }
}

// Keep the id array consumable by older versions and the Drive adapter.
// An absent timestamp means unknown. Last edit is a different event.
export const trashTimeKey = (workspace: string, id: string) => workspace + '.trash.when.' + id

export function trashedAt(workspace: string, id: string) {
  try {
    const stamp = localStorage.getItem(trashTimeKey(workspace, id))
    if (stamp && Number.isFinite(Date.parse(stamp))) return stamp
  } catch { /* The original trash list remains authoritative. */ }
}

export function updateTrash(workspace: string, id: string, restore: boolean) {
  const current = readTrash(workspace)
  // Never overwrite an unreadable existing list, or claim a quota failure succeeded.
  if (!current) return
  const next = current.filter(key => key !== id)
  if (!restore) next.push(id)
  try {
    localStorage.setItem(workspace + '.trash', JSON.stringify(next))
    // A metadata write must never invalidate a completed move or restore.
    try {
      const key = trashTimeKey(workspace, id)
      if (restore) localStorage.removeItem(key)
      else if (!current.includes(id)) {
        localStorage.removeItem(key)
        localStorage.setItem(key, new Date().toISOString())
      }
    } catch { /* Low quota can leave the move date unavailable. */ }
    return next
  } catch { /* Caller shows an actionable message. */ }
}
