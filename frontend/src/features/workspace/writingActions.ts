import { studioFetch } from '../../adapters/platform'
import { saveBlob } from '../../adapters/files'
import { projectExtension } from '../../ports/nativeFiles'
import type { Article } from '../articles/articlePlan'
import { readProject, writingFile } from '../projects/verso'
import type { LibraryItem } from './projectLibrary'

export async function downloadWriting(doc: Article, guard?: () => void) {
  const file = await writingFile(doc)
  guard?.()
  const name = (doc.slug || doc.title || doc.kind || 'article')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0,80)
  return saveBlob(file, name + projectExtension)
}

export async function writingAction(item: LibraryItem, action:'rename'|'copy'|'export', name:string,
  guard:()=>void, fr:boolean) {
  const t = (en:string, french:string) => fr ? french : en
  const conflict = t('This document changed. Refresh before continuing.',
    'Ce document a changé. Actualisez avant de continuer.')
  const failed = t('Could not open or save this document.', 'Ouverture ou enregistrement impossible.')
  const ref = item.document
  if (!ref) throw Error(failed)
  const path = (id:string) => '/api/articles/'+encodeURIComponent(id)
  const res = await studioFetch(path(ref.id), {cache:'no-store'})
  if (!res.ok) throw Error(failed)
  const doc: Article = await res.json()
  guard()
  if (doc.id!==ref.id || (doc.kind || 'article')!==ref.kind || doc.revision!==item.revision)
    throw Error(conflict)
  if (action==='export') {
    await downloadWriting(doc,guard)
    return
  }
  let draft = doc
  if (action==='copy') {
    // Use the same identity, block and publication reset rules as importing a copy.
    const result = await readProject(await writingFile(doc),'copy')
    if (result.kind!=='writing') throw Error(failed)
    draft = result.article
  }
  if (draft.status!=='draft') throw Error(conflict)
  guard()
  const response = await studioFetch(path(draft.id), {
    method:'PUT', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...draft,title:name.trim()}),
  })
  if (!response.ok) throw Error(response.status===409 ? conflict : failed)
  const saved:Article = await response.json()
  guard()
  if (saved.id!==draft.id) throw Error(failed)
  window.dispatchEvent(new Event('studio:articleschanged'))
  return 'document:'+saved.id
}
