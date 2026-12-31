import assert from 'node:assert/strict'
import {globSync,readFileSync} from 'node:fs'

export async function offlineArchive(page){
  // Vite serves source modules here. Supply the exact worker that the production
  // service worker caches so large offline archives can still run in a worker.
  const workers=globSync('dist/assets/archive.worker-*.js')
  assert.equal(workers.length,1)
  assert.ok(readFileSync('dist/offline/worker.js','utf8').includes(workers[0].slice(4)))
  await page.context().route('**/archive.worker.ts*',route=>route.fulfill({
    contentType:'text/javascript',path:workers[0],
  }))
  await page.context().setOffline(true)
}
