export type Folder = { id: string; name: string; items: string[]; colour?: string }
export function foldersOf(workspace: string) {
  const raw: unknown = JSON.parse(localStorage.getItem(workspace + '.folders') ?? '[]')
  if (
    !Array.isArray(raw) ||
    !raw.every(
      (f) =>
        typeof f?.id === 'string' &&
        typeof f.name === 'string' &&
        Array.isArray(f.items) &&
        f.items.every((v: unknown) => typeof v === 'string'),
    )
  )
    throw Error('Invalid folders / Dossiers invalides')
  return raw as Folder[]
}

export function storeFolders(workspace: string, current: Folder[], next: Folder[]) {
  // Do not silently overwrite metadata changed in another window or damaged on disk.
  if (JSON.stringify(foldersOf(workspace)) !== JSON.stringify(current)) return false
  localStorage.setItem(workspace + '.folders', JSON.stringify(next))
  return true
}
