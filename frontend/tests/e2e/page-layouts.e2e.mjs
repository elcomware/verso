import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/page-layouts'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 360, height: 806 }, hasTouch: true, colorScheme:'dark' })
page.setDefaultTimeout(15000)
const errors=[]
page.on('pageerror',error=>errors.push(error.message))
const button = (name,root=page) => root.getByRole('button', { name, exact: true }).first()
const tap = (name,root) => button(name,root).tap()
const dialog = page.locator('dialog.tool-sheet')
const category=dialog.getByLabel('Template category')
const read = async () => {
  await saveLocal(page,false)
  const [record] = await (await page.request.get(app + '/api/projects')).json()
  return (await page.request.get(app + '/api/projects/' + record.id)).json()
}
const check = async kind => {
  await category.waitFor()
  assert.equal(await category.inputValue(),kind)
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
}
try {
  await page.goto(app + '/#quick')
  await tap('Blank carousel')
  await page.locator('.sv-modes [data-stage=design]').tap()
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  const before = await read()
  assert.ok(before.pages.length > 1)
  await tap('More')
  await tap('Templates')
  await check('carousel')
  await dialog.getByLabel('Find a page template').fill('indigo')
  assert.equal(await dialog.locator('.tile').count(),5)
  await dialog.screenshot({ path: out + '/carousel.png' })
  await dialog.getByRole('button',{name:/^Indigo Wave · Page 2/}).tap()
  await dialog.waitFor({state:'hidden'})
  const after = await read()
  assert.equal(after.pages[0].id, before.pages[0].id)
  assert.equal(after.pages[0].edition,'indigo-wave')
  assert.equal(after.pages[0].duration, before.pages[0].duration)
  assert.equal(after.format, before.format)
  assert.deepEqual(after.pages.slice(1), before.pages.slice(1))
  await tap('Undo')
  assert.deepEqual((await read()).pages, before.pages)

  await page.setViewportSize({width:1490,height:930})
  for(const [route,title,kind,example] of [
    ['create','Blank post','poster','Announcement'],
    ['info','Blank infographic','infographic','Step by step · 3 steps'],
    ['diagrams','Blank diagram','diagram','Flowchart'],
  ]){
    await page.goto(app+'/#'+route)
    await tap(title)
    await page.locator('.sv-modes [data-stage=design]').tap()
    await tap('Templates')
    await check(kind)
    await button(example,dialog).waitFor()
    if(kind==='poster')await button('Night market',dialog).waitFor()
    await category.selectOption('carousel')
    await dialog.getByRole('button',{name:/^Violet Grid · Page 1/}).waitFor()
    await category.selectOption(kind)
    await tap(example,dialog)
    await dialog.waitFor({state:'hidden'})
  }

  await page.goto(app+'/#videos')
  const moon = 'The Moon That Almost Missed Class'
  await page.locator('.cg-card').filter({hasText:moon}).tap()
  await tap('Open a copy',page.locator('.cg-selected'))
  await page.locator('.pm-root').waitFor()
  const film=await read()
  assert.equal(film.pages.length,12)
  await tap('Templates')
  await check('video')
  assert.equal(await dialog.getAttribute('aria-label'),'Scene templates')
  // The three editable title/credit cards from the documentary appear
  // alongside the 3D, Moon, character and maths sequences. Source clips stay in their film.
  const scenes=dialog.locator('.tile').filter({hasText:/^Scene /})
  assert.equal(await scenes.count(),43+9+27)
  for(const [title,count] of [['From the First Line',3],['The Last Beam',28],[moon,12],['Character Studio',9],['One Wheel, Six Questions',27]]){
    assert.equal(await dialog.locator('.page-layouts > section').filter({has:page.getByRole('heading',{name:title,exact:true})}).locator('.tile').count(),count)
  }
  await dialog.screenshot({path:out+'/video.png'})
  await tap('Doodle animation',dialog)
  await dialog.waitFor({state:'hidden'})
  const fresh=await read()
  assert.equal(fresh.id,film.id)
  assert.deepEqual(fresh.captions,film.captions)
  assert.deepEqual(fresh.pages.slice(1),film.pages.slice(1))
  assert.equal(fresh.pages[0].duration,film.pages[0].duration)
  assert.deepEqual(fresh.pages[0].timing,film.pages[0].timing)
  assert.equal(fresh.pages[0].en.title,'MY FIRST DOODLE')
  await tap('Undo')
  assert.deepEqual((await read()).pages,film.pages)
  await page.locator('.sv-modes [data-stage=design]').tap()
  await tap('Templates')
  await check('video')
  await tap('Close tools')
  await page.getByLabel('Language',{exact:true}).selectOption('fr')
  await page.getByTitle('Templates',{exact:true}).click()
  await dialog.getByLabel('Catégorie de modèles').waitFor()
  assert.equal(await dialog.getAttribute('aria-label'),'Modèles de scène')
  await dialog.getByLabel('Rechercher un modèle de page').fill('lune')
  assert.equal(await dialog.locator('.tile').count(),12)
  // Escape clears a native search input before it dismisses the sheet.
  await dialog.getByLabel('Rechercher un modèle de page').fill('')
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  assert.deepEqual(errors,[])
  console.log('Page and scene templates, phone, cross-category browsing, replacement, timing, captions and undo passed.')
} finally {
  await browser.close()
}
