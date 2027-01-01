// The bundled examples are no longer listed in the app. Build the real recipe
// and store it as a project, so suites can still edit a complete design.
import assert from 'node:assert/strict'
import { build } from 'esbuild'

export async function seedDesign(page, base, id, format) {
  const { outputFiles: [bundle] } = await build({
    stdin: { contents: "export {buildDesign} from './src/features/catalog/catalog'", resolveDir: process.cwd() },
    define: { 'import.meta.url': 'location.href' }, bundle: true, format: 'iife', globalName: 'recipes',
    loader: { '.jpg': 'dataurl' }, write: false,
  })
  const script = base + '/recipes.js'
  await page.route(script, r => r.fulfill({ contentType: 'text/javascript', body: bundle.text }))
  await page.goto(base + '/#projects')
  await page.addScriptTag({ url: script })
  const project = await page.evaluate(async ({id,format}) => JSON.parse(JSON.stringify(await recipes.buildDesign(id,format))), {id,format})
  await page.unroute(script)
  assert.ok((await page.request.put(base + '/api/projects/' + project.id, { data: project })).ok(), id)
  await page.reload()
  return project
}
