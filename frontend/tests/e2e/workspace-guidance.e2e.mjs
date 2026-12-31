import {designFolds} from '../helpers/design-folds.mjs'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/workspace-guidance'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(5000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
const button = name => page.getByRole('button', {name, exact:true})
const field = name => page.getByLabel(name, {exact:true})
const shot = async name => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out+'/'+name+'.png', animations:'disabled', caret:'hide' })
}
try {
  await page.goto(base+'/#help')
  const search = field('Search help')
  await search.fill('no matching guide')
  await button('Show all topics').click()
  assert.equal(await search.inputValue(), '')
  await search.fill('recover')
  await button('Open Trash').waitFor()
  await shot('help')
  await button('Open Trash').click()
  await page.locator('.ws-trash').waitFor()
  await button('Open My projects').click()
  await page.locator('.ws-project').waitFor()
  await page.goto(base+'/#create')
  await button('Blank post').click()
  const title = page.getByRole('textbox', {name:'Headline', exact:true})
  await title.fill('A season by the sea')
  await title.press('End')
  await page.locator('.sv-inspector summary[aria-label="Text formatting"]').click()
  for(const [label,num] of [['Layer size','72'],['Layer line height','134']]){
    await field(label).fill(num)
    await field(label).press('Enter')
    assert.equal(await field(label).inputValue(), num)
  }
  await shot('write')
  await page.locator('.sv-modes [data-stage=design]').click()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('[data-layer="title"]').first().click()
  await button('Find a setting').click()
  const find = page.getByRole('searchbox', { name:'Find a setting' })
  await find.fill('no such control')
  await button('Clear search').click()
  assert.equal(await find.inputValue(), '')
  await find.press('Escape')
  assert.equal(await find.count(),0)
  assert.ok(await button('Find a setting').evaluate(n=>n===document.activeElement))
  const tabs=page.getByRole('group',{name:'Layer settings'})
  assert.equal(await tabs.getByRole('button',{name:'Type'}).getAttribute('aria-pressed'),'true')
  await tabs.getByRole('button',{name:'Content'}).click()
  assert.equal(await tabs.getByRole('button',{name:'Content'}).getAttribute('aria-pressed'),'true')
  assert.equal(await field('Selected text').inputValue(),'A season by the sea')
  assert.equal(await field('Layer type size').count(),0)
  await tabs.getByRole('button',{name:'Type'}).click()
  await designFolds(page,'Typography')
  assert.equal(await field('Layer type size').inputValue(), '72')
  assert.equal(await field('Line height').inputValue(), '134')
  await shot('design')
  assert.deepEqual(errors, [])
  console.log('Help recovery, Trash to My projects, inspector search and type settings across stages passed.')
} catch(error) {
  await shot('failure')
  throw error
} finally {
  await browser.close()
}
