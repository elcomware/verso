import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

// The production Video route now opens CreativeGallery. Mount FilmStarters
// separately so its original clips and projects remain covered by the tests.
export async function startFilmGallery() {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
  await server.listen()
  return server
}

// Import through Projects on the production host. No state is shared with
// the Vite fixture, and every subsequent edit uses the production editor.
export async function importFilm(page, host, use) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), use()])
  const buffer = await readFile(await file.path())
  await page.goto(host + '/#projects')
  await page.locator('.ss-projects input[accept*=".ewstudio"]').setInputFiles({
    name: file.suggestedFilename(), mimeType: 'application/zip', buffer,
  })
  await page.locator('.pm-root').waitFor({ timeout: 20000 })
}
