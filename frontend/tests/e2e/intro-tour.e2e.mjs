// Disposable local server. Real draft storage and native browser undo, no seeded projects.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'
import { checkTourResume } from '../helpers/intro-resume.mjs'

const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
await checkTourResume(root, out)
const profile = await mkdtemp(join(tmpdir(), 'verso-intro-'))
const errors = []
const trace = []
let page, context
async function launch() {
  await context?.close()
  context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.STUDIO_BROWSER || undefined,
    viewport: { width: 1366, height: 768 }, colorScheme: 'light', locale: 'en-GB', serviceWorkers: 'block',
  })
  await context.route('**/*', route => new URL(route.request().url()).origin === root ? route.continue() : route.abort())
  context.setDefaultTimeout(12000)
  page = context.pages()[0] || await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(root + '/#home')
  await page.locator('.home-primary').waitFor()
}
const btn = name => page.getByRole('button', { name, exact: true })
const pressed = k => page.keyboard.press(k)
const focused = async target => target.evaluate(el => el === document.activeElement)
async function tabTo(target, reverse = false) {
  await target.first().waitFor()
  for (let i = 0; i < 130; i++) {
    if (await focused(target.first())) return
    await pressed(reverse ? 'Shift+Tab' : 'Tab')
  }
  assert.fail('Keyboard cannot reach ' + target)
}
async function choose(target, reverse) {
  await tabTo(target, reverse)
  await pressed('Enter')
}
async function shot(id) {
  await page.evaluate(() => document.fonts.ready)
  const state = await page.evaluate(() => {
    const el = document.activeElement
    const r = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return {
      focus: el.ariaLabel || el.title || el.innerText?.slice(0,65),
      visible: r.width > 0 && r.height > 0 && r.bottom <= innerHeight && r.top >= 0,
      outline: style.outline, theme: document.documentElement.dataset.theme,
      location: location.hash, draft: document.querySelector('.direct-copy')?.textContent,
      recents: document.querySelectorAll('.home-record').length,
      dialog: document.querySelector('dialog[open]')?.innerText,
    }
  })
  trace.push({id, ...state})
  await page.screenshot({path:out+'/'+id+'.png', animations:'disabled'})
  console.log(id, state.focus, state.draft, state.recents)
  return state
}
async function openTour() {
  await pressed('F1')
  await page.getByRole('dialog', {name:'Help & shortcuts'}).waitFor()
  await choose(btn('Introductory tour'))
  await page.locator('.intro-tour').waitFor()
}
try {
  await launch()
  await choose(btn('Skip tour'))
  await page.locator('.intro-offer').waitFor({state:'hidden'})
  assert.ok(await focused(page.locator('.home-primary')))
  await shot('skipped')
  await launch()
  assert.equal(await page.locator('.intro-offer').count(),0)
  assert.equal((await shot('relaunched-empty')).recents,0)
  await choose(page.locator('.home-primary'))
  await choose(page.locator('[data-format=posters]'))
  await choose(page.locator('.new-title').getByRole('button',{name:'Blank poster'}))
  const board = page.locator('.pe-board')
  await board.locator('canvas').first().waitFor()
  await choose(page.locator('.sv-tools').getByTitle('Text',{exact:true}))
  const draft = page.locator('.direct-copy')
  await draft.waitFor()
  await page.keyboard.type('Open')
  assert.equal((await shot('before-help')).draft, 'Open')
  await openTour()
  assert.equal((await shot('first')).focus,'Close tour')
  await choose(btn('Next'))
  await page.getByText('Make the words yours').waitFor()
  await shot('next')
  await tabTo(btn('Back'),true)
  await shot('back')
  await tabTo(btn('Close tour'),true)
  assert.ok((await shot('exit-focus')).visible)
  await pressed('Escape')
  await page.locator('dialog[open]').waitFor({state:'detached'})
  assert.ok(await focused(draft))
  await shot('escaped')
  await openTour()
  await page.getByText('Make the words yours').waitFor()
  await shot('resumed')
  await choose(btn('Close tour'))
  await page.locator('dialog[open]').waitFor({state:'detached'})
  assert.ok(await focused(draft))
  await page.keyboard.type(' day')
  assert.equal((await shot('second-word')).draft,'Open day')
  await pressed('Control+z')
  assert.equal((await shot('undo')).draft, 'Open')
  await page.keyboard.type(' day')
  await pressed('Control+Enter')
  await saveLocal(page)
  await launch()
  await page.locator('.home-record').first().waitFor()
  assert.equal((await shot('reopened-home')).recents,1)
  await choose(page.locator('.home-record .home-tile'))
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('[title="Select Open day"]').waitFor()
  await openTour()
  await choose(btn('Back'))
  await page.getByText('Choose a starting point').waitFor()
  await shot('replayed')
  await choose(btn('Close tour'))
  await page.locator('dialog[open]').waitFor({state:'detached'})
  await page.locator('[title="Select Open day"]').waitFor()
  await shot('draft-after-replay')
  await choose(btn('Return to workspace'))
  await page.locator('.home-record').first().waitFor()
  assert.equal((await shot('final-home')).recents,1)
  assert.deepEqual(errors,[])
} catch(error) {
  await shot('failure')
  throw error
} finally {
  await writeFile(out+'/trace.json',JSON.stringify({trace,errors},null,2))
  await context?.close()
  await rm(profile,{recursive:true,force:true})
}
