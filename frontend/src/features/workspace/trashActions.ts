import { studioFetch } from '../../adapters/platform'
import type { Summary } from '../projects/model'
import { request } from '../projects/project'
import { readTrash, updateTrash } from '../projects/projectTrash'

type Folder = { id: string; name: string; items: string[] }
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
type Delivery = { status: string; project?: string; approval?: { projectId: string } }
// The server still owns permissions, revision checks, sync and media pins.
// Confirm the whole selection before sending the first conditional DELETE.
export async function purgeProjects(
  workspace: string,
  selection: Summary[],
  guard: () => void,
  checkQueue: boolean,
  removed: (id: string) => void,
  fr: boolean,
) {
  const t = (en: string, french: string) => (fr ? french : en)
  const conflict = t(
    'Trash changed. Close and check the selection again.',
    'La corbeille a changé. Vérifiez la sélection.',
  )
  const ids = new Set(selection.map((p) => p.id))
  if (!ids.size || ids.size !== selection.length) throw Error(conflict)
  const rows = await request<Summary[]>('', { cache: 'no-store' })
  guard()
  if (!selection.every((p) => rows.some((r) => r.id === p.id && r.revision === p.revision)))
    throw Error(conflict)
  if (checkQueue) {
    const res = await studioFetch('/api/deliveries', { cache: 'no-store' })
    if (!res.ok)
      throw Error(t('Could not check scheduled posts.', 'Vérification des publications impossible.'))
    const jobs: Delivery[] = await res.json()
    if (
      jobs.some(
        (j) =>
          !['published', 'confirmed', 'cancelled'].includes(j.status) &&
          (j.approval?.projectId
            ? ids.has(j.approval.projectId)
            : selection.some((p) => p.name === j.project)),
      )
    )
      throw Error(
        t(
          'A scheduled post still uses this selection. Check Planner first.',
          'Une publication utilise cette sélection. Vérifiez le planning.',
        ),
      )
  }
  const check = (remaining: Summary[]) => {
    guard()
    const trashed = readTrash(workspace)
    if (!trashed || !remaining.every((p) => trashed.includes(p.id))) throw Error(conflict)
  }
  check(selection)
  for (const [index, p] of selection.entries()) {
    check(selection.slice(index))
    await request('/' + encodeURIComponent(p.id), {
      method: 'DELETE',
      headers: { 'If-Match': String(p.revision) },
    })
    removed(p.id)
    // Only forget metadata for acknowledged deletions. A partial failure
    // leaves every unprocessed project in Trash for review.
    if (!updateTrash(workspace, p.id, true)) throw Error(conflict)
    const folders = foldersOf(workspace)
    if (folders.some((f) => f.items.includes(p.id)))
      localStorage.setItem(
        workspace + '.folders',
        JSON.stringify(folders.map((f) => ({ ...f, items: f.items.filter((id) => id !== p.id) }))),
      )
    for (const key of [workspace + '.stars', 'studio:starred-templates:' + workspace]) {
      const values: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      if (Array.isArray(values) && values.includes(p.id))
        localStorage.setItem(key, JSON.stringify(values.filter((id) => id !== p.id)))
    }
  }
}
