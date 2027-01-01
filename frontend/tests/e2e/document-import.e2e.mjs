import { openProjectFileAction } from '../helpers/project-file-menu.mjs'
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { zipSync,strToU8 } from 'fflate'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/document-import'
await mkdir(out,{recursive:true})
const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const paragraph=(text,style='Normal')=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/></w:pPr><w:r><w:t>'+text+'</w:t></w:r></w:p>'
const source={
  '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  '_rels/.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>'),
  'word/document.xml':strToU8('<w:document xmlns:w="'+word+'" xmlns:r="'+rel+'" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><w:body>'+
    paragraph('Quarterly review','Title')+paragraph('In the classroom','Heading1')+
    '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Literacy</w:t></w:r><w:hyperlink r:id="site"><w:r><w:t> report</w:t></w:r></w:hyperlink></w:p>'+
    ['Reading','Writing'].map(s=>'<w:p><w:pPr><w:numPr><w:numId w:val="3"/></w:numPr></w:pPr><w:r><w:t>'+s+'</w:t></w:r></w:p>').join('')+
    '<w:tbl><w:tr><w:tc>'+paragraph('Class')+'</w:tc><w:tc>'+paragraph('Score')+'</w:tc></w:tr></w:tbl>'+
    '<w:p><w:r><w:drawing><a:docPr descr="School façade"/><a:blip r:embed="photo"/></w:drawing></w:r></w:p>'+
    '</w:body></w:document>'),
  'word/_rels/document.xml.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="photo" Type="'+rel+'/image" Target="media/image1.jpg"/>'+
    '<Relationship Id="site" Type="'+rel+'/hyperlink" TargetMode="External" Target="https://example.org/reading"/></Relationships>'),
  'word/numbering.xml':strToU8('<w:numbering xmlns:w="'+word+'"><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="3"><w:abstractNumId w:val="2"/></w:num></w:numbering>'),
  'word/media/image1.jpg':await readFile('../assets/builtin/images/photographs/facade.jpg')
}
const file=(buffer,name='Quarterly review.docx')=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(buffer)})
const valid=file(zipSync(source))
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({deviceScaleFactor:2,viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
    page.setDefaultTimeout(9000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',route=>{
      const request=route.request()
      if(new URL(request.url()).origin===url)return route.continue()
      errors.push(request.url())
      return route.abort()
    })
    await page.goto(url+'/#projects')
    const start=()=>openProjectFileAction(page,'Import document')
    const box=page.locator('.document-import')
    const input=box.locator('input[type=file]')
    const open=box.getByRole('button',{name:'Import document',exact:true})
    const rows=async()=>await (await page.request.get(url+'/api/articles')).json()
    const initial=(await rows()).length
    await start()
    if(theme==='light'){
      for(const invalid of [
        file(Buffer.from('invalid')),
        file(zipSync({...source,'word/document.xml':strToU8('<!DOCTYPE doc><doc/>')})),
        file(zipSync({...source,'../x':strToU8('invalid path')})),
        file(zipSync({...source,'word/vbaProject.bin':strToU8('invalid part')})),
        file(Buffer.from('bad\u0000text'),'text.txt')
      ]){
        await input.setInputFiles(invalid)
        await box.getByRole('alert').waitFor()
        assert.equal(await open.count(),0)
      }
      await page.setViewportSize({width:320,height:700})
      await input.setInputFiles(file(Buffer.from(Array(201).fill('School').join('\n\n')),'school.txt'))
      await open.waitFor()
      assert.ok(await open.isDisabled())
      await box.getByRole('radio',{name:/Book/}).check()
      assert.ok(await open.isEnabled())
      await page.screenshot({path:out+"/import-mobile.png"})
      assert.ok(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
      await page.keyboard.press('Escape')
      await box.waitFor({state:'hidden'})
      assert.equal((await rows()).length,initial)
      await page.setViewportSize({width:1480,height:960})
      await start()
    }
    const wordFile=process.env.STUDIO_DOCX_FIXTURE
    await input.setInputFiles(wordFile?file(await readFile(wordFile)):valid)
    await open.waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/docimport-'+theme+'.png',animations:'disabled'})
    await box.locator('summary').click()
    await box.locator('details img').waitFor()
    assert.match(await box.locator('details').innerText(),/Literacy report/)
    assert.equal((await rows()).length,initial)
    const book=theme==='dark'
    if(book)await box.getByRole('radio',{name:/Book/}).check()
    await open.click()
    const board=page.locator('dialog.studio-articles')
    await board.getByLabel('Heading 1',{exact:true}).fill('New section')
    assert.equal(await board.locator('.wr-project-title').textContent(),'Quarterly review')
    const saved=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles/'))
    await board.getByRole('button',{name:'Save draft',exact:true}).click()
    const response=await saved
    assert.equal(response.ok(),true,await response.text().then(s=>s.slice(0,120)))
    const record=await (await page.request.get(response.url())).json()
    assert.equal(record.kind,book?'book':'article')
    assert.equal(record.status,'draft')
    assert.equal(record.cms,'manual')
    assert.equal(record.blocks[0].text,'New section')
    assert.equal(record.blocks[1].runs[0].bold,true)
    if(wordFile)assert.equal(record.blocks[1].runs[1].italic,true)
    else assert.equal(record.blocks[1].runs[1].href,'https://example.org/reading')
    assert.equal(record.blocks[2].kind,'list')
    assert.equal(record.blocks[2].text,'Reading\nWriting')
    assert.deepEqual(record.blocks[3].cells,[['Class','Score']])
    assert.match(record.blocks[4].src,/^data:image\/jpeg/)
    assert.equal((await rows()).length,initial+1)
    console.log(theme,record.kind,'converted, edited and saved')
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
