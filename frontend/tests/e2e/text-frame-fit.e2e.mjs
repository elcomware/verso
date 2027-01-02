// Real authored linked headline overflows its existing frame; explicit fit
// must preserve words, neighbouring layers, and frame geometry.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 page.setDefaultTimeout(15000)
 const errors=[],external=[];let request
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.origin!==base){external.push(url.hostname);return r.abort()}
  if(req.method()==='POST'&&url.pathname.startsWith('/api/draft-sets'))request=JSON.parse(req.postData())
  return r.continue()
 })
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 const shot=name=>page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
 await page.goto(base+'/#create');await btn('Content wizard').click()
 const modal=page.locator('.cw-shell'),field=name=>modal.locator('.cw-content').getByLabel(name,{exact:true})
 const section=modal.getByRole('region',{name:'Selected draft set'})
 await field('Topic or idea').fill('Kora School open day')
 await field('Key point 1').fill('Open day on 12 June at 15:00. Families meet at the library.')
 await btn('Choose formats',modal).click()
 for(const name of ['Post','Carousel','Infographic','Diagram','Video','Article','Book'])await field(name).setChecked(['Post','Video'].includes(name))
 await btn('Find a headline',modal).click()
 const old='Kora School open day · 12 June',revised='Kora School family day · 12 Jun'
 await field('Headline').fill(old);await btn('Create drafts',modal).click()
 await btn('Review',modal.locator('.cw-bottom')).click()
 await btn('Prepare selected drafts',section).click();await section.getByText('Ready for review: 2 / 2',{exact:true}).waitFor()
 await btn('Save selected drafts',section).click();await section.getByText('Saved drafts: 2',{exact:true}).waitFor()
 const receipt=await(await page.request.get(base+'/api/draft-sets/'+request.id)).json(),id=receipt.outputs.find(r=>r.kind==='post').id
 const read=async()=>await(await page.request.get(base+'/api/projects/'+id)).json()
 const original=await read(),layer=original.pages[0].layers.find(l=>l.field==='title'),body=original.pages[0].layers.find(l=>l.field==='body')
 await btn('Open saved Post',section).click()
 const hit=page.locator('.pe-board .hit[data-layer="'+layer.id+'"]'),next=page.locator('.pe-board .hit[data-layer="'+body.id+'"]')
 const inspector=page.locator('.pe-inspect')
 await hit.click();await btn('Content',inspector.locator('.ss-tabs')).click()
 await inspector.getByLabel('Selected text',{exact:true}).fill(revised)
 const bounds=async()=>({headline:await hit.boundingBox(),body:await next.boundingBox()})
 const before=await bounds()
 assert.ok(before.headline.y+before.headline.height>before.body.y+1,JSON.stringify(before))
 await shot('overflow')
 const action=btn('Fit text to frame',inspector)
 await action.click()
 const after=await bounds()
 assert.ok(after.headline.y+after.headline.height<=after.body.y,JSON.stringify(after))
 await page.keyboard.press('Control+s')
 const waitSaved=async test=>{
  for(let n=0;n<80;n++){const p=await read();if(test(p))return p;await page.waitForTimeout(100)}
  assert.fail('Saved project did not reach expected state')
 }
 const fitted=await waitSaved(p=>p.pages[0].layers.find(l=>l.id===layer.id).size<layer.size)
 const actual=fitted.pages[0].layers.find(l=>l.id===layer.id)
 assert.equal(fitted.pages[0].en.title,revised)
 for(const field of ['x','y','w','h','face','ink','bold','align'])assert.equal(actual[field],layer[field],field)
 assert.deepEqual(fitted.pages[0].layers.filter(l=>l.id!==layer.id),original.pages[0].layers.filter(l=>l.id!==layer.id))
 await shot('fitted')
 await page.getByTitle('Undo',{exact:true}).first().click()
 await page.waitForFunction(id=>document.querySelector('.pe-inspect')?.textContent.includes('Fit text to frame'),layer.id)
 await page.getByTitle('Redo',{exact:true}).first().click();await page.keyboard.press('Control+s')
 await waitSaved(p=>p.pages[0].layers.find(l=>l.id===layer.id).size===actual.size)
 await page.reload();await hit.click();const reopened=await bounds()
 assert.ok(reopened.headline.y+reopened.headline.height<=reopened.body.y)
 await shot('reopened')
 await page.getByTitle('Export',{exact:true}).first().click()
 const output=page.locator('dialog.poster-output')
 await output.locator('.po-proof img').waitFor()
 const [download]=await Promise.all([page.waitForEvent('download'),btn('Export PNG',output).click()])
 await download.saveAs(out+'/approved-'+theme+'.png')
 await writeFile(out+'/project-'+theme+'.json',JSON.stringify(await read(),null,2))
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 await writeFile(out+'/proof-'+theme+'.json',JSON.stringify({id,layer:layer.id,before,after,reopened,originalSize:layer.size,fittedSize:actual.size,frameUnchanged:true,title:revised},null,2))
 await page.close()
 }
}finally{await browser.close()}
