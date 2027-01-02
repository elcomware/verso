// REV-005: local writing must not require a provider or speech engine.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {documentProjects} from '../helpers/writing-gallery.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:'light',serviceWorkers:'block',permissions:[]})
 page.setDefaultTimeout(15000)
 const requests=[],external=[],errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin!==base&&url.protocol!=='blob:'&&url.protocol!=='data:'){external.push(url.hostname);return r.abort()}
  if(url.pathname.startsWith('/api/'))requests.push({method:r.request().method(),path:url.pathname})
  return r.continue()
 })
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 const field=name=>page.getByLabel(name,{exact:true})
 const title='Kora School courtyard guide',headline='A welcoming courtyard',revised='A courtyard for every family'
 const sentence='Families can meet near the library after the open day.'
 await page.goto(base+'/#articles');await btn('New article').click()
 await field('Headline').fill(title);await field('Paragraph 1').fill(sentence)
 await field('Paragraph 1').press('Control+Home');await btn('Insert Image').click()
 const insert=page.locator('.wr-media-insert')
 await insert.locator('input[type=file]').setInputFiles('../assets/builtin/images/photographs/facade.jpg')
 await btn('Replace photo',insert).waitFor()
 await insert.getByLabel(/· Alt/).fill('Light on a building façade')
 await btn('Insert image',insert).click()
 const figure=page.locator('.ab-block figure img').first()
 await figure.waitFor()
 const image=await figure.evaluate(async el=>{await el.decode();return el.src})
 const hash=createHash('sha256').update(image).digest('hex')
 const dialog=page.locator('dialog.studio-articles'),add=async kind=>{
  await field('New block type').selectOption(kind);await btn('Add block',dialog).click()
 }
 await add('h2');await field('Heading 3').fill(headline)
 await btn('Save draft',dialog).click();await dialog.getByText(/Draft saved/).waitFor()
 const before=requests.slice()
 assert.ok(!before.some(r=>/\/api\/media\/generation|\/api\/voices|\/api\/social\//.test(r.path)),'Optional generation and social APIs not required for ordinary writing: '+JSON.stringify(before))
 await page.screenshot({path:out+'/saved.png',animations:'disabled'})
 await field('Paragraph 2').focus();await btn('Insert voice excerpt').click()
 await btn('Generate voice',insert).click()
 const voices=page.getByRole('dialog',{name:'Generate voice',exact:true})
 await voices.getByText(/Download a natural English or French voice/).waitFor()
 assert.equal(await voices.getByRole('button',{name:'Generate',exact:true}).count(),0)
 await page.screenshot({path:out+'/optional-voice-unavailable.png',animations:'disabled'})
 await btn('Back to excerpt',voices).click();await btn('Cancel',insert).click()
 assert.equal(await figure.getAttribute('src'),image)
 await field('Heading 3').fill(revised)
 await btn('Save draft',dialog).click();await dialog.getByText(/Draft saved/).waitFor()
 await page.reload()
 await (await documentProjects(page,'article')).filter({hasText:title}).click()
 assert.equal(await field('Headline').inputValue(),title)
 assert.equal(await field('Heading 3').innerText(),revised)
 assert.equal(await field('Paragraph 2').innerText(),sentence)
 assert.equal(createHash('sha256').update(await figure.getAttribute('src')).digest('hex'),hash)
 await page.screenshot({path:out+'/reopened.png',animations:'disabled'})
 assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 assert.ok(!requests.some(r=>r.method==='POST'&&/generation\/render|voices\/install/.test(r.path)))
 await writeFile(out+'/receipt.json',JSON.stringify({title,headline,revised,hash,ordinaryCalls:before,optionalCalls:requests.slice(before.length),noExternal:true},null,2))
 console.log('Actual local article, image and heading reopened without optional speech generator or network.')
}finally{await browser.close()}
