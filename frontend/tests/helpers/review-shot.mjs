import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { reviewPhoneContext } from './review-viewport.mjs'

// Review 03 switches a live document from a 2x desktop to a 3x phone.
// Playwright's screenshot resets an overridden DPR to the context default.
// Keep the same browser session and capture the phone's native surface instead.
const phone = { ...reviewPhoneContext.viewport, deviceScaleFactor: reviewPhoneContext.deviceScaleFactor, mobile: true }
const sessions = new WeakMap()

export async function reviewPhone(page) {
  await page.setViewportSize({ width: phone.width, height: phone.height })
  const session = sessions.get(page) ?? await page.context().newCDPSession(page)
  sessions.set(page, session)
  await session.send('Emulation.setDeviceMetricsOverride', phone)
}

// Restore both Playwright's viewport and the manual Chrome phone metrics.
export async function reviewDesktop(page, viewport) {
  const session = sessions.get(page)
  if (session) {
    await session.send('Emulation.clearDeviceMetricsOverride')
    sessions.delete(page)
  }
  await page.setViewportSize(viewport)
  assert.equal(await page.evaluate(() => innerWidth), viewport.width)
}

export async function reviewShot(page, options) {
  const size = page.viewportSize()
  if (size?.width !== phone.width || size.height !== phone.height)
    return page.screenshot(options)
  const session = sessions.get(page)
  assert.ok(session, 'Call reviewPhone before using the phone viewport')
  const dpr = await page.evaluate(async () => {
    await document.fonts.ready
    const transitions = document.getAnimations().filter(a =>
      a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))
    await Promise.allSettled(transitions.map(a => a.finished))
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    return devicePixelRatio
  })
  assert.equal(dpr, phone.deviceScaleFactor)
  const { data } = await session.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const bytes = Buffer.from(data, 'base64')
  assert.equal(bytes.readUInt32BE(16), phone.width * dpr)
  assert.equal(bytes.readUInt32BE(20), phone.height * dpr)
  await writeFile(options.path, bytes)
  return bytes
}
