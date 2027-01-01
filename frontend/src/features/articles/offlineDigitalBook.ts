import { zipSync, strToU8 } from 'fflate'
import { articleBook } from './articleBook.ts'
import { defaultContents, defaultLayout } from './bookDesign.ts'
import { articleIssue } from './articleText.ts'
import type { Article } from './articlePlan.ts'

export type OfflineBookOptions = { cover: boolean; contents: boolean; embedRecordings: boolean; includeTranscripts?:boolean }

// Standalone publication, never an editable project archive. Existing media
// validation and the offline renderer's CSP remain the only source of content.
export function offlineDigitalBook(a: Article, fr: boolean, options: OfflineBookOptions) {
  if (a.kind !== 'book' || !a.title.trim() || articleIssue(a.blocks, fr, true)) throw Error('Invalid book')
  const layout = a.layout || defaultLayout
  const edition = { ...a, layout: { ...layout, toc: options.contents, contents: { ...(layout.contents || defaultContents), links: true } } }
  const source = articleBook(edition, fr, 'book', undefined, '', options)
  const french = a.locale ? a.locale === 'fr' : fr
  const readme = french
    ? 'Extrayez le ZIP et ouvrez index.html dans votre navigateur. Aucune connexion nécessaire. Seuls les médias locaux sélectionnés sont intégrés. Les titres et légendes existants sont conservés ; les transcriptions saisies suivent l’option choisie.'
    : 'Extract the ZIP and open index.html in a browser. No connection is required. Only selected local recordings are embedded. Existing media titles and captions are retained; authored transcripts follow the selected option.'
  return new Blob([new Uint8Array(zipSync({'index.html': strToU8(source), 'README.txt': strToU8(readme)}))], {type:'application/zip'})
}
