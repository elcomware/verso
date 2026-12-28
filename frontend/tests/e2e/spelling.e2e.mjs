// Exercise the production language indexes in a real modal and on a phone.
// The only permitted traffic is to the disposable loopback application.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync, strFromU8 } from 'fflate'
import { gunzipSync } from 'node:zlib'
import { versoAgent, spellerFromRows } from '../../src/verso-agent/index.ts'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/spelling'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport:{width:1366,height:840} })
page.setDefaultTimeout(8000)
const errors = [], loads = []
let fail = false
page.on('pageerror', e => errors.push(e.message))
await page.route('**/*', r => {
  const url = r.request().url()
  if (/^https?:/.test(url) && !url.startsWith(origin + '/')) { errors.push(url); return r.abort() }
  if (url.includes('/spelling/')) {
    const name = new URL(url).pathname
    loads.push(name)
    assert.equal(r.request().method(), 'GET')
    assert.equal(url, origin + name)
    if (fail) return r.fulfill({ status:503, body:'' })
  }
  return r.continue()
})
const shell = page.locator('.cw-shell')
const panel = page.locator('.vs-spelling-panel')
const topic = shell.getByLabel('Topic or idea', {exact:true})
const button = (name, root=panel) => root.getByRole('button', { name, exact:true })
const shot = name => page.screenshot({ path:out + '/' + name + '.png', animations:'disabled', caret:'hide' })
const check = async field => {
  await field.focus()
  await page.keyboard.press('F7')
  await panel.waitFor()
}
const dismiss = async () => {
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.ok(await shell.isVisible())
}
async function resource(file) {
  const response = await page.request.get(origin + '/spelling/' + file)
  assert.equal(response.status(), 200)
  return response.body()
}
try {
  const licence = (await resource('notices.txt')).toString()
  assert.match(licence, /Mozilla Public License Version 2.0/)
  assert.match(licence, /en_GB-ise/)
  const files = unzipSync(await resource('sources.zip'))
  assert.equal(strFromU8(files['notices.txt']), licence)
  for (const lang of ['en','en-gb','fr']) {
    for (const file of ['index.aff','index.dic','license','package.json'])
      assert.ok(files['dictionary-' + lang + '/' + file]?.length > 0)
  }
  for (const lang of ['en','fr']) {
    const rows = gunzipSync(await resource(lang + '.bin')).toString().split('\n')
    const bank = spellerFromRows(rows, lang)
    if (lang === 'fr') {
      assert.equal(strFromU8(files['french-expanded.txt']), rows.map(s => s.slice(s.indexOf('\0') + 1)).join('\n'))
      for (const w of ['personnalisées','l’école','développement','aujourd’hui']) assert.ok(bank.has(w), w)
    } else for (const w of ['organisation','organization','colour','color','infographics']) assert.ok(bank.has(w),w)
    assert.ok(bank.has('LinkedIn'))
    let checked=0
    const unique=new Set()
    const topics=['School admissions','Website design','workflow','brand','teacher','workshop',
      'grant proposal','passation de projet','customer support','orchard diary']
    for(const topic of topics)for(const audience of ['','parents','staff','clients','parents and staff']){
      for(const tone of ['direct','warm','formal'])for(const goal of ['guide','invite','explain']){
        const brief={...versoAgent.start(lang).brief,topic,audience,tone,goal}
        const plan=versoAgent.context(brief,'post','closing')
        const primary=new Set()
        for(const seed of [0,1,2,3]){
          const ideas=versoAgent.sentences(brief,bank,seed)
          assert.equal(ideas.length,3,[lang,topic,audience,tone,goal,seed].join(' '))
          assert.equal(ideas[0].role,goal)
          primary.add(ideas[0].text)
          assert.deepEqual(new Set(ideas.map(x=>x.role)),new Set(['guide','invite','explain']))
          for(const {text} of ideas){
            unique.add(text)
            assert.deepEqual(versoAgent.reviewSentence(text,plan),[],text)
          }
          checked++
        }
        assert.equal(primary.size,4,[lang,topic,audience,tone,goal].join(' '))
      }
    }
    assert.ok(unique.size>=370)
    console.log(lang,rows.length,'forms,',checked,'sentence sets and',unique.size,'distinct lines verified')
  }

  await page.goto(origin + '/#create')
  await button('Content wizard',page).click()
  await topic.fill('How can we wrok together?')
  assert.deepEqual(loads, [])
  fail = true
  await check(topic)
  await panel.getByRole('alert').waitFor()
  await dismiss()
  assert.equal(await topic.inputValue(),'How can we wrok together?')
  fail = false
  await check(topic)
  await button('work').waitFor()
  await shot('english')
  await button('work').click()
  assert.equal(await topic.inputValue(),'How can we work together?')
  await topic.fill('Vallora and Vallora')
  await check(topic)
  await button('Ignore once').click()
  await panel.getByText(/1 to review/).waitFor()
  await button('Remember in workspace').click()
  await panel.getByText(/No spelling issues/).waitFor()
  assert.equal(await topic.inputValue(),'Vallora and Vallora')
  await dismiss()
  await page.reload()
  await button('Content wizard', page).click()
  await check(topic)
  await panel.locator('summary').click()
  await button('Forget vallora').click()
  await panel.getByText(/2 to review/).waitFor()
  await dismiss()

  await shell.getByLabel('Writing language').selectOption('fr')
  await topic.fill('Les parents devant l’ecole.')
  await check(topic)
  assert.equal(await panel.getByLabel('Dictionary language').inputValue(),'fr')
  await button('l’école').waitFor()
  await shot('french')
  await page.setViewportSize({width:320,height:568})
  await topic.evaluate(el=>el.scrollIntoView({block:'center'}))
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  await button('l’école').waitFor()
  const bounds=await panel.boundingBox()
  assert.ok(bounds.x>=0 && bounds.x+bounds.width<=320 && bounds.y>=0 && bounds.y+bounds.height<=568,JSON.stringify(bounds))
  assert.ok(await panel.locator('strong').evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
    el.getBoundingClientRect().right <= el.nextElementSibling.getBoundingClientRect().left))
  await shot('phone')
  await button('l’école').click()
  assert.equal(await topic.inputValue(),'Les parents devant l’école.')
  await page.setViewportSize({width:1366,height:840})
  await topic.fill('Inscriptions scolaires')
  await button('Choose formats',shell).click()
  const action=shell.getByLabel('Call to action')
  await action.fill('Ma phrase.')
  await button('Suggest a closing line',shell).click()
  const picks=shell.locator('.cw-actions .cw-options button')
  await picks.first().waitFor()
  const before=await picks.allTextContents()
  assert.equal(await action.inputValue(),'Ma phrase.')
  await button('More suggestions',shell).click()
  await page.waitForFunction(t=>document.querySelector('.cw-actions .cw-options button').textContent!==t,before[0])
  const chosen=await picks.first().locator('span').innerText()
  await picks.last().scrollIntoViewIfNeeded()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await shot('sentences')
  await picks.first().click()
  assert.equal(await action.inputValue(),chosen)
  await button('Find a headline',shell).click()
  await shell.locator('.cw-options button').first().click()
  await button('Create drafts',shell).click()
  await button('Post',shell.locator('.cw-strip')).click()
  const first=shell.getByLabel('Paragraph 1',{exact:true})
  const wrong='Les écoles vérifie les nouvelles demandes.'
  const right='Les écoles vérifient les nouvelles demandes.'
  await first.fill(wrong)
  assert.equal(await first.inputValue(),wrong)
  await button('Keep original',shell).click()
  assert.equal(await first.inputValue(),wrong)
  await first.fill('L’école vérifient la nouvelle demande.')
  await first.fill(wrong+' Ensuite.')
  await shell.locator('.cw-agreement').waitFor()
  await shell.locator('.cw-agreement').scrollIntoViewIfNeeded()
  await shot('grammar')
  await button('Replace “vérifie” with “vérifient”',shell).click()
  assert.equal(await first.inputValue(),right+' Ensuite.')
  assert.equal(await button('Unlock section 1',shell).count(),1)
  await shell.getByTitle('Undo draft change').click()
  assert.equal(await first.inputValue(),wrong+' Ensuite.')
  assert.ok(!loads.some(p=>!['/spelling/en.bin','/spelling/fr.bin'].includes(p)))
  assert.deepEqual(errors,[])
  console.log('Spelling, offline source credits, missing-index retry, accepted edits, ignored and remembered terms, mobile and language switching passed.')
} catch(e) {
  await shot('error')
  throw e
} finally { await browser.close() }
