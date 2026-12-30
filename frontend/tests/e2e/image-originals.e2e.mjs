// Local source, different working rendition, two clean profiles; no online services.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
async function profile() {
  const p = await browser.newPage()
  await p.route('**/proof.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<input type=file>' }),
  )
  await p.goto(server.resolvedUrls.local[0] + 'proof.html')
  await p.evaluate(async () => {
    globalThis.qa = Object.assign(
      {},
      ...(await Promise.all(
        [
          'features/projects/model',
          'features/projects/portable',
          'features/projects/dependencies',
          'adapters/creativeLibrary',
          'adapters/platform',
          'ports/nativeFiles',
        ].map((x) => import('/src/' + x + '.ts')),
      )),
    )
  })
  return p
}
try {
  const source = await profile()
  const { data, digest } = await source.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 2400
    c.height = 1600
    c.getContext('2d').fillRect(20, 30, 500, 800)
    const original = await new Promise((resolve) => c.toBlob(resolve))
    const digest = await qa.hash(new Uint8Array(await original.arrayBuffer()))
    await qa.imageOriginal(qa.localNamespace(), digest, original)
    c.width = 120
    c.height = 80
    const working = c.toDataURL('image/jpeg')
    const doc = qa.createProject()
    doc.pages[0].picture = working
    doc.pages[0].en.caption = 'Edited'
    doc.pages.push(qa.clonePage(doc.pages[0]))
    doc.imageSources = [
      {
        working: await qa.workingHash(working),
        digest,
        size: original.size,
        mime: original.type,
        source: 'Upload',
        revision: 1,
        author: 'Test',
        license: 'Personal',
        attribution: 'Unchanged',
        clearance: 'relink',
      },
    ]
    if ((await qa.unpack(await qa.makeBackup(doc), 'project')).info.files.length !== 1)
      throw Error('Unapproved original escaped')
    doc.imageSources[0].clearance = 'confirmed'
    const file = await qa.makeBackup(doc)
    if ((await qa.unpack(file, 'project')).info.files.length !== 2)
      throw Error('Missing or duplicated original')
    return { data: Array.from(new Uint8Array(await file.arrayBuffer())), digest }
  })
  const target = await profile()
  await target
    .locator('input')
    .setInputFiles({ name: 'image.verso', mimeType: 'application/zip', buffer: Buffer.from(data) })
  await target.context().setOffline(true)
  const result = await target.evaluate(async (digest) => {
    const { project, restore } = await qa.openBackup(document.querySelector('input').files[0])
    const key = qa.localNamespace() + '.restore.' + project.id
    localStorage.setItem(key, 'pending')
    if (
      !(await restore(() => Promise.resolve()).then(
        () => false,
        (e) => /Interrupted/.test(e.message),
      ))
    )
      throw Error('Unfinished restore overwritten')
    localStorage.removeItem(key)
    await restore(() => Promise.resolve())
    const blob = await qa.imageOriginal(qa.localNamespace(), digest)
    const bitmap = await createImageBitmap(blob)
    return [
      bitmap.width,
      bitmap.height,
      project.imageSources[0].attribution,
      project.pages.length,
      localStorage.getItem(key),
    ]
  }, digest)
  assert.deepEqual(result, [2400, 1600, 'Unchanged', 2, null])
  console.log(
    'Clean-profile offline original, consent, attribution, deduplication and interrupted restore passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
