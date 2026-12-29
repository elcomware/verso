import { build } from 'esbuild'

// Exercise the production generator and font metrics in the current browser.
export async function loadComposition(page, url) {
  const parts = ['projects/model', 'rendering/render', 'rendering/scene', 'rendering/artGuard',
    'catalog/guidedProjects', 'catalog/Campaigns', 'composition/generate', 'composition/quality', 'packs/photography']
  const bundle = await build({
    stdin: { contents: parts.map(s => "export * from './src/features/" + s + "'").join(';'), resolveDir: process.cwd() },
    define: { 'import.meta': '{}' }, bundle: true, format: 'iife', globalName: 'art', write: false,
    loader: { '.jpg': 'dataurl' },
  })
  const script = url + '/composition-proof.js'
  await page.route(script, route => route.fulfill({ contentType:'text/javascript', body:bundle.outputFiles[0].text }))
  await page.goto(url + '/#home')
  await page.locator('.sh-home').waitFor()
  await page.addScriptTag({url:script})
  await page.evaluate(async () => { await art.fonts })
}
