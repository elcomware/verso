// Genuine book Structure workflow: every editable chapter page and its
// content moves atomically, with one Undo and recomputed reader contents.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {importBookFixture} from '../helpers/document-folds.mjs'
import {defaultContents,defaultLayout} from '../../src/features/articles/bookDesign.ts'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
    const errors=[];page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',route=>new URL(route.request().url()).origin===root?route.continue():route.abort())
    const editor=page.locator('dialog.studio-articles'),nav=editor.locator('.wr-page-list')
    const btn=(name,scope=editor)=>scope.getByRole('button',{name,exact:true})
    const title='Chapter order '+theme
    const group=[{id:'chapterGroup',name:'Illustrations'}]
    const b=(id,text,kind='paragraph',print,groups)=>({id,text,kind,...(print?{print}:{}),...(groups?{groups}:{})})
    const blocks=[
      b('front','Opening','paragraph',{part:'front',matterGroup:'Preface'}),
      b('a','Chapter A','h2',{part:'body',division:'First part'}),b('a1','First chapter content'),b('br1','','pagebreak'),
      b('a2','A continuation','h3',{division:'First part',pageTitle:'Continuation'}),b('a3','Linked group content','paragraph',undefined,group),b('br2','','pagebreak'),
      b('b','Chapter B','h2',{division:'First part'}),b('b1','Second chapter content'),b('br3','','pagebreak'),
      b('c','Chapter C','h2',{division:'Second part'}),b('c1','Third chapter content'),
      b('back','Appendix','paragraph',{part:'back',matterGroup:'Sources'}),
    ]
    await page.goto(root+'/#books')
    await importBookFixture(page,'School code',book=>({...book,title,layout:{...defaultLayout,toc:true,contents:{...defaultContents,include:'chapters',title:'Contents'}},blocks}))
    await nav.waitFor()
    const headings=()=>nav.locator('[data-type=chapter] .wr-part-toggle span').allTextContents()
    assert.deepEqual(await headings(),['Chapter · Chapter A','Chapter · Chapter B','Chapter · Chapter C'])
    // Import deliberately remaps portable IDs to a new independent document.
    // Establish the real native IDs before moving, then check they survive.
    const save=async()=>{
      const [response]=await Promise.all([
        page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles/')),
        btn('Save draft').click()
      ])
      assert.ok(response.ok(),await response.text())
      return response.json()
    }
    const baseline=await save()
    const imported=new Map(blocks.map((block,index)=>[block.id,baseline.blocks[index]]))

    await btn('Chapter options Chapter A',nav).click()
    const modal=editor.getByRole('dialog',{name:'Chapter order'})
    assert.ok(await btn('Move chapter earlier',modal).isDisabled())
    await btn('Move chapter later',modal).click()
    await modal.waitFor({state:'hidden'})
    assert.deepEqual(await headings(),['Chapter · Chapter B','Chapter · Chapter A','Chapter · Chapter C'])
    assert.deepEqual(await nav.locator('.wr-page-link small').allTextContents(),['i','1','2','3','4','5'])
    const read=async()=>{
      const records=await (await page.request.get(root+'/api/articles')).json()
      const saved=records.find(a=>a.title===title)
      return saved?(await page.request.get(root+'/api/articles/'+saved.id)).json():null
    }
    const saved=await save()
    assert.ok(saved)
    const reopened=await read()
    assert.deepEqual(reopened.blocks,saved.blocks)
    assert.deepEqual(saved.blocks.map(b=>b.id),['front','b','b1','br1','a','a1','br2','a2','a3','br3','c','c1','back'].map(id=>imported.get(id).id))
    assert.deepEqual(saved.blocks.find(b=>b.id===imported.get('a3').id).groups,imported.get('a3').groups)
    assert.equal(saved.blocks.find(b=>b.id===imported.get('a2').id).print.pageTitle,'Continuation')
    await btn('Chapter options Chapter A',nav).click()
    assert.ok(await btn('Move chapter later',modal).isDisabled(),'Cannot cross the next named Part')
    await btn('Close',modal).click()
    await btn('Undo body edit').click()
    assert.deepEqual(await headings(),['Chapter · Chapter A','Chapter · Chapter B','Chapter · Chapter C'])
    await btn('Redo body edit').click()
    assert.deepEqual(await headings(),['Chapter · Chapter B','Chapter · Chapter A','Chapter · Chapter C'])
    await btn('Preview').click()
    const toc=editor.frameLocator('.bk-preview iframe').locator('nav[aria-labelledby=contents]')
    await toc.waitFor()
    const links=await toc.locator('a').allTextContents()
    assert.ok(links.findIndex(v=>v.includes('Chapter B'))<links.findIndex(v=>v.includes('Chapter A')))
    assert.ok(links.findIndex(v=>v.includes('Chapter A'))>=0&&links.findIndex(v=>v.includes('Chapter B'))>=0)
    await page.screenshot({path:out+'/chapter-order-'+theme+'.png',animations:'disabled'})
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
