import {offlineArchive} from '../helpers/offline-archive.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage()
  await page.route('**/backup-test.html', (r) =>
    r.fulfill({ body: '<!doctype html><meta charset="utf-8">', contentType: 'text/html' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'backup-test.html')
  await page.evaluate(async () => {
    window.studio = Object.assign(
      {},
      ...(await Promise.all(
        ['/src/features/projects/portable.ts', '/src/features/projects/model.ts', '/src/features/animation/timing.ts', '/src/features/video/motionAudio.ts'].map(
          (path) => import(path),
        ),
      )),
    )
  })
  await offlineArchive(page)
  const result = await page.evaluate(async () => {
    const { makeBackup, openBackup, createProject, defaults, importTrack, shoreline, loadTrack } =
      window.studio
    async function failure(run) {
      try {
        await run()
      } catch (error) {
        return error.message
      }
      throw Error('Expected a failed operation')
    }
    const doc = createProject()
    doc.locale = 'fr'
    doc.pages[0].fr.title = 'Lomé à vélo'
    const damaged = await failure(() => openBackup(new Blob(['invalid container'])))
    const unsupported = await failure(() =>
      makeBackup({ ...doc, pages: [{ ...doc.pages[0], layers: [{ face: 'Restricted Face' }] }] }),
    )
    const restricted = await failure(() =>
      makeBackup({ ...doc, pages: [{ ...doc.pages[0], edition: 'account-brand' }] }),
    )
    const source = await failure(() =>
      makeBackup({
        ...doc,
        pages: [{ ...doc.pages[0], timing: { ...defaults, source: { asset: 'lost', seconds: 10 } } }],
      }),
    )
    await importTrack(doc.id, shoreline())
    await importTrack(doc.id, shoreline(), 'voice')
    await window.studio.saveMix(doc.id, { gain: 0.3, muted: true, trimStart: 2, fadeOut: 1 }, 'voice')
    const file = await makeBackup(doc)
    const { project, restore } = await openBackup(file)
    const quota = await failure(() =>
      restore(async () => {
        throw Error('Quota exceeded')
      }),
    )
    const clean = !(await loadTrack(project.id)) && !(await loadTrack(project.id, 'voice'))
    await restore(async () => project.id)
    const voice = await loadTrack(project.id, 'voice')
    return {
      clean,
      voice: [voice.gain, voice.muted, voice.trimStart, voice.fadeOut, voice.approved],
      damaged,
      unsupported,
      restricted,
      source,
      quota,
      copy: project.id !== doc.id,
      title: project.pages[0].fr.title,
      size: (await loadTrack(project.id)).file.size,
      original: (await loadTrack(doc.id)).file.size,
    }
  })
  assert.match(result.damaged, /damaged/)
  assert.match(result.unsupported, /Restricted Face/)
  assert.match(result.restricted, /private pack/)
  assert.match(result.source, /video original is missing/)
  assert.equal(result.quota, 'Quota exceeded')
  assert.ok(result.copy && result.clean && result.size > 0)
  assert.equal(result.size, result.original)
  assert.deepEqual(result.voice, [0.3, true, 2, 1, true])
  assert.equal(result.title, 'Lomé à vélo')
  console.log(
    'Offline two-track round trip, font and private resource checks, missing source, simulated quota rollback and retry passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
