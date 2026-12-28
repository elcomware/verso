// Native summaries and documents share one project library. Use a fresh local
// profile containing two independently saved examples of each category.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { writingDraft } from '../../src/features/articles/writingStarters.ts'
import { loadComposition } from '../helpers/composition.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/project-library'
await mkdir(out, { recursive:true })
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport:{width:1600,height:1000} })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const root = page.locator('.ws-project')
const category = root.locator('select[data-filter=category]')
const sort = root.getByLabel('Sort projects', { exact:true })
const format = root.getByLabel('Filter by format', { exact:true })
const search = root.getByLabel('Search folders and projects', { exact:true })
const button = name => root.getByRole('button', {name, exact:true})
const names = () => root.locator('.ws-open strong').allTextContents()
const capture = async name => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path:out + '/' + name + '.png', animations:'disabled', caret:'hide' })
}
const kinds = ['poster','carousel','infographic','diagram','video','article','book']
try {
  await loadComposition(page, url)
  const visual = await page.evaluate(() => [
    ['diagram','Field report','editorial',0,'Garden committee'],
    ['infographic','Campus life','bold',0,'Admissions guide'],
    ['video','Hotel essentials','vintage',2,'A slower weekend'],
    ['carousel','Field report','vintage',2,'After planting'],
    ['poster','Product pulse','modern',1,'Behind the spike'],
    ['video','Design practice','editorial',3,'The covered walkway'],
    ['infographic','Product pulse','modern',2,'Weekly reports'],
    ['carousel','Campus life','bold',1,'Campus visits'],
    ['diagram','Business briefing','bold',1,'Workshop review'],
    ['poster','Field report','editorial',2,'The community garden'],
  ].map(([kind,name,style,slot,title]) => {
    const input={kind:kind==='video'?'poster':kind,item:art.packs.find(p=>p.name===name),locale:'en',style}
    const {project}=art.propose(input,0,slot)
    const doc=kind==='video'?art.campaignVideo(project):project
    return {...doc,name:title}
  }))
  const draft = (kind, i) => writingDraft(kind, 'UTC', 'en', i)
  const items = [draft('article',2),draft('book',3),...visual.slice(0,8),draft('book',1),draft('article',1),...visual.slice(8)]
  const expected = []
  for (const item of items) {
    const endpoint = item.kind ? 'articles' : 'projects'
    const response = await page.request.put(url + '/api/' + endpoint + '/' + item.id, {data:item})
    assert.ok(response.ok(), (item.title || item.name) + ' ' + (await response.text()).slice(0,160))
    expected.push({kind:item.kind || item.contentType, name:item.title || item.name})
  }
  await page.goto(url + '/#projects')
  await page.reload()
  await button('My content').click()
  await root.getByText('1–5 of 14 projects', { exact:true }).waitFor()
  assert.deepEqual(await category.locator('option').evaluateAll(options=>options.map(o=>o.value)), ['all',...kinds])
  const recent = expected.slice().reverse()
  assert.deepEqual(await names(), recent.slice(0,5).map(v=>v.name))
  await root.locator('.ws-thumbnail canvas[data-rendered]').nth(2).waitFor()
  await capture('projects')
  await button('Import document').click()
  const choose=page.getByRole('dialog',{name:'Import document'})
  await choose.getByRole('button',{name:'Import book'}).click()
  const board=page.locator('dialog.studio-articles')
  await board.getByLabel('Book file').waitFor({state:'attached'})
  await board.getByRole('button',{name:'Close books'}).click()
  await board.waitFor({state:'hidden'})
  const seen = await names()
  for (let i=0; i<2; i++) {
    await button('Next page').click()
    seen.push(...await names())
  }
  assert.deepEqual(seen, recent.map(v=>v.name))
  assert.equal(await button('Next page').isDisabled(), true)
  for (const kind of kinds) {
    await category.selectOption(kind)
    const pair = expected.filter(v=>v.kind===kind).map(v=>v.name)
    assert.equal(pair.length,2)
    const isText = kind==='article'||kind==='book'
    assert.equal(await format.count(), isText?0:1)
    assert.equal(await root.locator('.ws-designs [data-kind="'+kind+'"]').count(),2)
    for (const [key,want] of [
      ['Oldest first',pair], ['Last edited',pair.slice().reverse()],
      ['Name A–Z',pair.slice().sort((a,b)=>a.localeCompare(b,'en'))],
      ['Name Z–A',pair.slice().sort((a,b)=>b.localeCompare(a,'en'))],
    ]) {
      await sort.selectOption(key)
      assert.deepEqual(await names(),want,kind+' '+key)
    }
    await search.fill(pair[0].toLowerCase())
    assert.deepEqual(await names(),[pair[0]])
    await search.fill('')
    if (kind==='book') {
      await search.blur()
      await capture('books')
    }
  }
  await category.selectOption('poster')
  await format.selectOption('square')
  await button('Clear filters').waitFor()
  await category.selectOption('article')
  assert.equal((await names()).length, 2)
  await category.selectOption('all')
  assert.equal(await format.inputValue(), 'All formats')
  for (const [width,height] of [[2560,1440],[1366,768],[1024,768],[768,1024],[390,844],[320,640]]) {
    await page.setViewportSize({width,height})
    for (const kind of ['all','book']) {
      await category.selectOption(kind)
      const overflow = await root.evaluate(el => {
        const controls = [...el.querySelectorAll('input,select')].filter(node=>node.getClientRects().length)
        return el.scrollWidth > el.clientWidth+1 || controls.some(node=>{
          const box=node.getBoundingClientRect()
          return box.x < -1 || box.right > innerWidth+1
        })
      })
      assert.equal(overflow,false,kind + ' control overflow at ' + width)
    }
  }
  await button('list view').click()
  await page.setViewportSize({width:390,height:844})
  await capture('mobile')
  assert.equal(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1), true)
  // The same document must be discoverable outside the Projects grid,
  // without hitting the visual-project endpoint or fetching the list again.
  await page.setViewportSize({width:1600,height:1000})
  const book = items.find(v=>v.kind==='book')
  const article = items.find(v=>v.kind==='article')
  const side = page.locator('#studio-navigation')
  let reads=0
  page.on('request', req=>{if(req.url()===url+'/api/articles')reads++})
  await button('Options for '+book.title).click()
  await button('Add to favourites').click()
  await side.getByRole('button',{name:book.title,exact:true}).waitFor()
  await page.keyboard.press('Control+k')
  await page.locator('.ft input').fill(article.title)
  await page.getByRole('button',{name:'Favourite '+article.title,exact:true}).click()
  await page.keyboard.press('Escape')
  await button('Favourites').click()
  assert.deepEqual((await names()).sort(),[book.title,article.title].sort())
  assert.equal(reads,0)
  const loaded=page.waitForResponse(res=>res.url()===url+'/api/articles/'+book.id)
  await side.getByRole('button',{name:book.title,exact:true}).click()
  assert.ok((await loaded).ok())
  await board.locator('.ar-scroll[aria-busy=false]').waitFor()
  await page.keyboard.press('Escape')
  await board.waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('All 7 categories, all 4 sorts, search, format reset, pagination and mobile list passed.')
} finally {
  await browser.close()
}
