// EW-079. Deliberately finish a request after the component has cancelled it.
// This mirrors a native bridge that cannot interrupt an in-flight message.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const mount = '/mount-reviews.jsx'
const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
  plugins: [{
    name: 'private-reviews-fixture',
    resolveId: id => id === mount ? id : null,
    load: id => id !== mount ? null : `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { SharedReviews } from '/src/features/teams/SharedReviews.tsx'
      import { closeOtherReviews } from '/src/features/review/reviewPreviews.ts'
      const root = createRoot(document.querySelector('main'))
      window.leave = () => root.unmount()
      window.signOut = closeOtherReviews
      root.render(<SharedReviews email="reader@example.test" fr={location.search === '?fr'} />)
    `,
  }],
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const page = await browser.newPage({ viewport: { width: 360, height: 806 }, hasTouch: true })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('download', () => errors.push('Unexpected download'))
  await page.route('**/reviews.html*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><main></main><script type=module src="${mount}"></script>`,
  }))
  await page.addInitScript(() => {
    const request = window.fetch
    const fixture = window.fixture = {
      pause: 'list', blocked: false, authorised: true, reads: 0, downloads: 0, revision: 1,
    }
    document.addEventListener('click', e => {
      if (e.target instanceof HTMLAnchorElement && e.target.download) fixture.downloads++
    }, true)
    const expiresAt = new Date(Date.now() + 3600000).toISOString()
    window.fetch = async (path, options) => {
      if (path === '/api/billing') return Response.json({
        signedIn: true, accountEnabled: true, accountId: 'a'.repeat(32),
      }, { headers: { 'X-Studio-Workspace': 'reader' } })
      if (!String(path).startsWith('/api/account/reviews')) return request(path, options)
      if (fixture.blocked) throw Error('Private server diagnostic')
      const kind = path === '/api/account/reviews' ? 'list' : path.split('/').at(-1)
      const item = {
        owner: 'owner@example.test', recipient: 'reader@example.test',
        project: 'design', name: 'Private brief', id: 'review',
        revision: fixture.revision, expiresAt, pages: [{id: 'first', number: 1, download: true}],
      }
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 32
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = fixture.revision === 1 ? 'red' : 'blue'
      ctx.fillRect(0, 0, 32, 32)
      const response = Response.json(kind === 'list'
        ? fixture.authorised ? [item] : []
        : { image: canvas.toDataURL('image/jpeg') })
      if (kind === 'preview') fixture.reads++
      if (kind === fixture.pause) {
        fixture.pause = ''
        const read = response.json.bind(response)
        response.json = async () => {
          fixture.signal = options.signal
          await new Promise(resolve => { fixture.release = resolve })
          return read()
        }
      }
      return response
    }
  })
  const url = server.resolvedUrls.local[0] + 'reviews.html'
  const tap = name => page.getByRole('button', {name, exact: true}).tap()
  const proof = page.locator('.shared-proof img')
  const memory = page.getByRole('checkbox')
  const article = page.locator('.shared-reviews article')
  const pause = kind => page.evaluate(k => { window.fixture.pause = k }, kind)
  const pending = () => page.waitForFunction(() => !!window.fixture.release)
  const hide = () => page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  const resume = async () => {
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await article.waitFor()
    assert.equal(await memory.isChecked(), false)
  }
  const release = async () => {
    await page.waitForFunction(() => window.fixture.signal?.aborted)
    await page.evaluate(async () => {
      window.fixture.release()
      delete window.fixture.release
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    assert.equal(await proof.count(), 0)
    assert.equal(await page.evaluate(() => window.fixture.downloads), 0)
  }

  await page.goto(url)
  await pending()
  await hide()
  await release()
  assert.equal(await article.count(), 0)
  for (const remember of [false, true]) {
    await resume()
    if (remember) await memory.check()
    await pause('preview')
    await tap('Review Private brief')
    await pending()
    await hide()
    await release()
    assert.equal(await article.count(), 0)
  }

  await resume()
  await memory.check()
  await tap('Review Private brief')
  await proof.waitFor()
  const original = await proof.getAttribute('src')
  await tap('Close')
  await page.evaluate(() => { window.fixture.revision++ })
  await tap('Review Private brief')
  await page.waitForFunction(src => {
    const img = document.querySelector('.shared-proof img')
    return img && img.src !== src
  }, original)
  for (const exit of ['close', 'signout', 'unmount']) {
    await pause('original')
    await tap('Download page 1')
    await pending()
    if (exit === 'close') {
      await tap('Close')
    } else if (exit === 'signout') {
      await page.evaluate(() => {
        window.fixture.authorised = false
        window.signOut()
      })
    } else {
      await page.evaluate(() => window.leave())
    }
    await release()
    if (exit === 'unmount') break
    if (exit === 'signout') {
      assert.equal(await article.count(), 0)
      assert.equal(await memory.isChecked(), false)
      await page.evaluate(() => { window.fixture.authorised = true })
      await tap('Refresh reviews')
    }
    await tap('Review Private brief')
    await proof.waitFor()
  }

  await page.goto(url + '?fr')
  await pending()
  await hide()
  await release()
  await page.evaluate(() => { window.fixture.blocked = true })
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  assert.match(await page.getByRole('alert').innerText(), /Accès indisponible/)
  assert.doesNotMatch(await page.locator('body').innerText(), /Private server diagnostic/)
  await page.evaluate(() => { window.fixture.blocked = false })
  await tap('Actualiser les partages')
  await tap('Voir Private brief')
  await proof.waitFor()
  assert.deepEqual(errors, [])
  console.log('Review lifecycle passed at 360 px with late list, previews, downloads, revision change and French recovery.')
} finally {
  await browser?.close()
  await server.close()
}
