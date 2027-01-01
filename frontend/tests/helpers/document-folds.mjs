import { writingFile } from '../../src/features/projects/verso.ts'
import { projectMime } from '../../src/ports/nativeFiles.ts'
import { writingDraft, writingStarters } from '../../src/features/articles/writingStarters.ts'
import { importDocument } from './writing-gallery.mjs'

// Follow the visible tab or drawer, leaving independently opened sections alone.
export async function openDocumentGroups(page, ...titles) {
  for (const title of titles) {
    const summary = page.locator('#wr-properties details.sv-fold > summary[aria-label="' + title + '"]:visible')
    await summary.waitFor()
    if (!(await summary.evaluate(node => node.parentElement.open))) await summary.click()
  }
}

// The old writing gallery is hidden. Exercise the same built-in book through
// My projects → Import document, including the normal import validation.
export async function importBookFixture(page, name, prepare = book => book) {
  const index = writingStarters.book.findIndex(starter => starter.name[0] === name)
  if (index < 0) throw new Error('Unknown book fixture ' + name)
  const book = prepare(writingDraft('book', 'UTC', 'en', index + 1))
  await importDocument(page, 'book')
  // The real document window starts a locked catalogue refresh. A hidden file
  // input can receive setInputFiles even while its enclosing surface is inert;
  // wait until normal user interaction is ready before dispatching the file.
  await page.locator('.studio-articles .ar-scroll[aria-busy="false"]').waitFor()
  await page.getByRole('button', { name: 'Import a draft', exact: true }).waitFor()
  await page.getByLabel('Book file', { exact: true }).setInputFiles({
    name: 'book.verso', mimeType: projectMime, buffer: Buffer.from(await (await writingFile(book)).arrayBuffer()),
  })
  await page.locator('.studio-articles .wr-project-title').waitFor()
}
