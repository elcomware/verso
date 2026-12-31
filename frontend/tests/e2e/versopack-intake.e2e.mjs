// Optional owner-only QA. No fixture bytes are served by the application.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, globSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const files = globSync('../.local/assets/*.versopack')
assert.equal(files.length, 7)
const server = await createServer({ plugins:[{name:'isolated-owner-fixture', enforce:'pre', transform(_,id){
  if(id.endsWith('/adapters/ownerScope.ts'))return "export const ownerScope=(key='owner-test')=>key==='owner-test'?key:undefined;export function bindOwnerScope(){};export function revokeOwnerScope(){}"
}}], server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  const out = process.env.STUDIO_RESULTS || 'test-results/owner'
  mkdirSync(out, { recursive: true })
  let still = 0
  await page.exposeFunction('saveStill', (locale, data) => {
    assert.ok(['en','fr'].includes(locale))
    writeFileSync(out + '/page-' + ++still + '-' + locale + '.png', Buffer.from(data.split(',')[1], 'base64'))
  })
  await page.exposeFunction('saveMotionProof', (key, data, seconds) => {
    assert.match(key, /^[a-z]+[0-9]+$/)
    const path = out + '/' + key + '.mp4'
    writeFileSync(path, Buffer.from(data, 'base64'))
    const [stream] = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_streams', '-of', 'json', path]),
    ).streams
    assert.equal(stream.codec_name, 'h264')
    assert.ok(Math.abs(+stream.duration - seconds) < 0.05)
    console.log(key, stream.width, stream.height, stream.duration)
  })
  // Only the acceptance runner creates a disposable database for this suite.
  if (process.env.STUDIO_RESULTS && process.env.STUDIO_PORT)
    await page.exposeFunction('persistQA', async (kind, doc) => {
      const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/api/' + kind + '/' + doc.id
      const result = await page.request.put(url, { data: doc })
      assert.ok(
        result.ok(),
        kind + ' ' + result.status() + ' ' + (result.ok() ? '' : (await result.text()).slice(0, 90)),
      )
      const saved = await (await page.request.get(url)).json()
      assert.equal(saved.id, doc.id)
      if (kind === 'projects') {
        assert.equal(saved.pages.length, doc.pages.length)
        for (const [i, g] of doc.pages.entries()) {
          assert.equal(saved.pages[i].timing?.stage?.frame, g.timing?.stage?.frame)
          assert.equal(saved.pages[i].timing?.model?.asset, g.timing?.model?.asset)
        }
        assert.deepEqual(saved.narrationScript, doc.narrationScript)
      } else assert.equal(saved.blocks.length, doc.blocks.length)
    })
  await page.route('**/proof.html', (r) => r.fulfill({ contentType: 'text/html', body: '<input type=file>' }))
  await page.goto(server.resolvedUrls.local[0] + 'proof.html')
  await page.evaluate(async () => {
    window.qa = Object.assign(
      {},
      ...(await Promise.all(
        [
          'features/media/versopack',
          'features/projects/verso',
          'features/projects/portable',
          'adapters/creativeLibrary',
          'features/rendering/render',
        ].map((p) => import('/src/' + p + '.ts')),
      )),
    )
  })
  await page.locator('input').setInputFiles('../.local/assets/Elcomware-Better-Website-Stronger-Brand.verso')
  const poster = await page.evaluate(async () => {
    const file = document.querySelector('input').files[0]
    const { project } = await qa.openBackup(file, 'open')
    const { project: copy } = await qa.openBackup(file, 'copy')
    if (copy.id === project.id || copy.pages[0].id === project.pages[0].id) throw Error('shared poster')
    const canvas = document.createElement('canvas')
    for (const lang of ['en', 'fr']) {
      await qa.paint(canvas, project.pages[0], project.format, lang)
      if ((await new Promise((resolve) => canvas.toBlob(resolve))).size < 1000) throw Error('empty poster')
    }
    copy.pages[0].edition = 'account-brand'
    // A generic loopback host must not persist owner-only projects.
    copy.ownerRestricted=true
    return [project.pages[0].layers.length, canvas.width, canvas.height]
  })
  assert.deepEqual(poster, [13, 1080, 1350])
  console.log('Standalone private poster: 13 editable layers, EN/FR PNG 1080 × 1350')
  let assets = 0,
    projects = 0
  for (const file of files) {
    await page.locator('input').setInputFiles(file)
    try {
      const result = await page.evaluate(async () => {
        const file = document.querySelector('input').files[0]
        const library = qa.creativeLibrary('owner-test')
        const pack = await qa.readPack(file, 'owner-test')
        if (pack.manifest.privateWorkspace) {
          if (
            await qa.readPack(file).then(
              () => true,
              () => false,
            )
          )
            throw Error('private pack accepted without scope')
          if (
            await qa
              .creativeLibrary('other')
              .install([pack])
              .then(
                () => true,
                () => false,
              )
          )
            throw Error('private pack escaped')
        }
        await library.install([pack])
        await library.install([pack])
        const [installed] = await library.list()
        const { manifest, blobs } = await library.open(installed)
        if (file.name.includes('Premium-Asset'))
          await (await import('/tests/helpers/motionProof.mjs')).collection({ ...installed, blobs })
        let index = 0
        for (const s of manifest.starters ?? []) {
          const blob = blobs.get(s.sha256)
          const a = await qa.readProject(blob, 'starter'),
            b = await qa.readProject(blob, 'starter')
          if (a.kind === 'visual') {
            if (file.name.includes('Visual-Design') && !index++) {
              const grouped = b.project.pages[0]
              grouped.containers = [{id:'pair',name:'Header'}]
              for (const layer of grouped.layers.slice(0,2)) {
                layer.folderId = 'pair'
                layer.folderName = 'Header'
              }
              const wrapped = await qa.readPack(await qa.starterPack(await qa.makeBackup(b.project)))
              const restored = await qa.readProject(wrapped.blobs.get(wrapped.manifest.starters[0].sha256),'starter')
              const copy = restored.project.pages[0]
              if (copy.containers[0].id === 'pair' || !copy.layers.slice(0,2).every(l=>l.folderId===copy.containers[0].id))
                throw Error('group lost')
            }
            if (file.name.includes('Motion-Animation'))
              await (await import('/tests/helpers/motionProof.mjs')).prove(b.project, 'starter' + ++index)
            if (
              a.project.id === b.project.id ||
              a.project.pages[0].id === b.project.pages[0].id ||
              a.project.pages[0].layers[0].id === b.project.pages[0].layers[0].id
            )
              throw Error('shared identity')
            if (manifest.privateWorkspace) {
              for (const page of a.project.pages) page.edition = 'account-brand'
              if (await qa.makeBackup(a.project).then(()=>true,()=>false)) throw Error('private export')
              if (!qa.privateDesign(a.project)) throw Error('private classification')
              continue
            }
            const { project } = await qa.openBackup(await qa.makeBackup(a.project), 'open')
            if (
              project.id !== a.project.id ||
              JSON.stringify(project.pages) !== JSON.stringify(a.project.pages) ||
              JSON.stringify(project.narrationScript) !== JSON.stringify(a.project.narrationScript)
            )
              throw Error('visual mismatch')
            await window.persistQA?.('projects', project)
            const canvas = document.createElement('canvas')
            for (const p of project.pages)
              for (const locale of s.locales) {
                await qa.paint(canvas, p, project.format, locale, 0.25)
                if (file.name.includes('Visual-Design')) await window.saveStill(locale, canvas.toDataURL())
                if ((await new Promise((resolve) => canvas.toBlob(resolve))).size < 1000)
                  throw Error('empty render')
              }
          } else {
            const { article } = await qa.readProject(await qa.writingFile(a.article), 'open')
            await window.persistQA?.('articles', article)
            if (
              article.id !== a.article.id ||
              article.id === b.article.id ||
              a.article.blocks[0].id === b.article.blocks[0].id ||
              article.title !== a.article.title
            )
              throw Error('writing mismatch')
          }
        }
        await library.remove(manifest.id, manifest.version)
        if ((await library.list()).length) throw Error('remove')
        return [manifest.assets.length, manifest.starters?.length ?? 0]
      })
      console.log(file, result)
      assets += result[0]
      projects += result[1]
    } catch (e) {
      console.error(file, e.message.slice(0, 600))
      throw e
    }
  }
  assert.deepEqual([assets, projects], [38, 17])
} finally {
  await browser.close()
  await server.close()
}
