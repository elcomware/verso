import {thinGrip} from '../helpers/resize-grips.mjs'
// Fill every audio lane through the inspector, using only the included recordings.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { addAudio } from '../helpers/audio-tracks.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/timeline-resize'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
page.setDefaultTimeout(16000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const mixer = page.locator('.pm-mixer')
const lanes = page.locator('.pm-sound')
const grip = page.locator('.pm-timeline-resizer')
const button = (root, name) => root.getByRole('button', { name, exact: true })
const snap = name => page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' })
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

async function heights() {
  await settle()
  return page.evaluate(() => Object.fromEntries(
    ['.pm-timeline', '.pm-clip', '.pm-sound', '.pm-sound > svg'].map(selector =>
      [selector, document.querySelector(selector).getBoundingClientRect().height]),
  ))
}
function grew(before, after) {
  for (const [selector, height] of Object.entries(before))
    assert.ok(height > 0 && after[selector] > height, selector + ' height ' + height + ' → ' + after[selector])
}
async function drag(dy) {
  const { x, y, width, height } = await grip.boundingBox()
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2, y + height / 2 + dy, { steps: 10 })
  await page.mouse.up()
  return heights()
}

// Scroll only the timeline. Check the entire lane and label are reachable
// below the pinned scene strip before Playwright can auto-scroll to a click.
async function reveal(index) {
  const lane = lanes.nth(index)
  await lane.evaluate((node, i) => {
    const view = node.closest('.pm-scroll')
    if (i === 0) view.scrollTop = 0
    else if (i === 11) view.scrollTop = view.scrollHeight
    else node.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, index)
  await settle()
  await checkVisible(index)
}

async function checkVisible(index) {
  const row = await lanes.nth(index).evaluate((node, i) => {
    const view = node.closest('.pm-scroll')
    const label = view.querySelectorAll('.pm-lane-name')[i].getBoundingClientRect()
    const scene = view.querySelector('.pm-line').getBoundingClientRect()
    const rect = node.getBoundingClientRect()
    const bottom = view.getBoundingClientRect().top + view.clientHeight
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
    return {
      visible: rect.top >= scene.bottom - 1 && rect.bottom <= bottom + 1 && node.contains(hit),
      aligned: Math.abs(label.top - rect.top) < 1 && Math.abs(label.bottom - rect.bottom) < 1,
      slot: node.dataset.slot, top: rect.top, end: rect.bottom, minimum: scene.bottom, bottom,
    }
  }, index)
  assert.ok(row.visible && row.aligned, JSON.stringify(row))
}

try {
  await page.goto(base + '/#videos')
  await page.locator('.cg-card').filter({ hasText: 'The Moon That Almost Missed Class' }).click()
  await button(page.locator('.cg-selected'), 'Open a copy').click()
  await lanes.nth(1).locator('svg').waitFor()
  await lanes.first().click()
  const kinds = [
    ['soundtrack', 'Music', 'Use music'],
    ['voice', 'Voiceover', 'Use voiceover'],
    ['effects', 'Sound effects', 'Shoreline ambience'],
  ]
  const labels = new Map()
  for (let number = 1; number <= 4; number++) {
    for (const [kind, label, source] of kinds) {
      const slot = number === 1 ? kind : kind + '-' + number
      labels.set(slot, number === 1 ? label : label + ' ' + number)
      if (number > 1 || kind === 'effects') {
        await addAudio(page, label)
        await button(mixer, source).click()
      }
      await page.locator('.pm-sound[data-slot="' + slot + '"] svg path').waitFor({ state: 'attached' })
    }
  }
  assert.equal(await lanes.count(), 12)
  assert.equal(await mixer.locator('.pm-track-row').count(), 12)
  await mixer.getByText('All 12 tracks are in use.').waitFor()
  for (const root of [mixer, page.locator('.pm-names')])
    assert.ok(await button(root, 'Add audio').isDisabled(), 'No thirteenth track')
  for (let i = 0; i < labels.size; i++) {
    await reveal(i)
    const lane = lanes.nth(i)
    const label = labels.get(await lane.getAttribute('data-slot'))
    await lane.click()
    assert.equal(await lane.getAttribute('aria-pressed'), 'true')
    assert.equal(await button(mixer, 'Edit ' + label).getAttribute('aria-pressed'), 'true')
  }
  assert.equal(await lanes.last().getAttribute('data-slot'), 'effects-4')
  await snap('01-twelve-tracks')
  await grip.waitFor()
  await thinGrip(grip)
  const initial = await heights()
  assert.ok(initial['.pm-timeline'] >= 232, 'Dense real mixes retain their automatic timeline space')
  const tall = await drag(-160)
  grew(initial, tall)
  await reveal(0)
  await snap('02-expanded-first')
  // A translucent disabled button lets scrolled track names bleed through.
  const clip = await button(page.locator('.pm-names'), 'Add audio').boundingBox()
  const header = await page.screenshot({ clip })
  await reveal(11)
  await snap('03-expanded-last')
  assert.ok(header.equals(await page.screenshot({ clip })), 'Pinned Add audio stays clear when tracks scroll behind it')
  const compact = await drag(250)
  grew(compact, tall)
  await reveal(0)
  await reveal(11)
  await snap('04-compact-last')
  await grip.dblclick()
  assert.deepEqual(await heights(), initial)
  await grip.press('ArrowUp')
  grew(initial, await heights())
  await grip.press('ArrowDown')
  assert.deepEqual(await heights(), initial)
  await grip.press('End')
  await settle()
  assert.equal(await grip.getAttribute('aria-valuenow'), await grip.getAttribute('aria-valuemax'))
  for (let i = 0; i < labels.size; i++) await checkVisible(i)
  await snap('05-expanded-all')
  assert.deepEqual(errors, [])
  console.log('All twelve independent tracks, capacity, scrolling, pointer resize, reset and keyboard sizing passed.')
} catch (error) {
  await snap('failure')
  throw error
} finally {
  await browser.close()
}
