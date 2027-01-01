import { openProjectFileAction } from './project-file-menu.mjs'
// New content starts from a preview. My projects owns stored drafts and imports.
export async function useWritingTemplate(page, name) {
  await page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: /^(Use template|Utiliser le modèle)$/ }).click()
}
export async function documentProjects(page, kind) {
  await page.goto(new URL('/#projects', page.url()).href)
  const projects = page.locator('.ws-project')
  await projects.locator('select[data-filter=category]').selectOption(kind)
  return projects.locator('[data-kind="' + kind + '"] .ws-open')
}
export async function importDocument(page, kind) {
  await documentProjects(page, kind)
  await openProjectFileAction(page,/^(Import document|Importer un document)$/)
  const choice = kind==='book' ? /^(Import book|Importer un livre)$/ : /^(Import article|Importer un article)$/
  await page.locator('.document-import').getByRole('button',{name:choice}).click()
}
