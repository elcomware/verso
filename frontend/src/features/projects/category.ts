import type { Project, ProjectContentType } from './model.ts'

// Match the native library's fallback for drafts that predate contentType.
// Avoid title matching, so renaming a project never changes its category.
export function projectCategory(doc: Project): ProjectContentType {
  if (doc.videoProject || doc.pages.some(page => page.timing?.source)) return 'video'
  if (doc.contentType && doc.contentType !== 'poster') return doc.contentType
  const first = doc.pages[0]
  if (first.edition === 'film' || first.edition === 'running' || first.edition?.startsWith('motion-'))
    return 'video'
  if (doc.pages.length > 1) return 'carousel'
  if (doc.contentType === 'poster') return 'poster'

  const ids = new Set<string>()
  for (const layer of first.layers ?? []) {
    ids.add(layer.id)
    if (layer.id.startsWith('Map-') && (layer.name === 'Index' || layer.name === 'Example' ||
        (layer.name === 'Number' && layer.en === '01'))) return 'infographic'
  }
  if ((ids.has('Category') && ids.has('Header-rule')) || (ids.has('connector') && ids.has('node-1')) ||
      ids.has('Map-1')) return 'diagram'
  if ((ids.has('Type') && ids.has('Footer-rule')) || (ids.has('Step-0') && ids.has('Detail-0')) ||
      (ids.has('step-1') && ids.has('note-1'))) return 'infographic'
  return 'poster'
}
