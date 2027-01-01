// Article and book writer share a neutral workbench. Check resolved CSS
// surfaces and readable semantic text, rather than trusting token declarations.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { importDocument } from '../helpers/writing-gallery.mjs'
import { writingDraft,writingStarters } from '../../src/features/articles/writingStarters.ts'
import { writingFile } from '../../src/features/projects/verso.ts'
import { projectMime } from '../../src/ports/nativeFiles.ts'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const rgb=value=>value.startsWith('#')?[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)):
  value.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number)
const luminance=channels=>channels.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0)
const ratio=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05)
try{
  for(const theme of ['light','dark'])for(const kind of ['article','book']){
    const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,
      locale:'en-GB',serviceWorkers:'block'})
    page.setDefaultTimeout(12000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const editor=page.locator('dialog.studio-articles')
    const verify=async kind=>{
      await editor.locator('.wr-sheet').first().waitFor()
      const values=await editor.evaluate(el=>{
        const sample=selector=>{
          const style=getComputedStyle(el.querySelector(selector))
          return [style.backgroundColor,style.color]
        }
        const style=getComputedStyle(el)
        return {surfaces:['.ar-top','.ar-story','.wr-sheet','#wr-tree','#wr-properties','.wr-status'].map(selector=>[selector,...sample(selector)]),
          tokens:['--sv-bg','--sv-panel','--sv-muted','--sv-accent','--sv-on-accent'].map(v=>style.getPropertyValue(v).trim())}
      })
      for(const [name,background,foreground] of values.surfaces){
        const bg=rgb(background),fg=rgb(foreground)
        if(theme==='dark'){
          assert.ok(Math.max(...bg)-Math.min(...bg)<=8,kind+' '+name+' is graphite/neutral, not blue-teal: '+background)
          assert.ok(Math.max(...bg)<65,kind+' '+name+' is a dark work surface')
        }else assert.ok(Math.min(...bg)>215,kind+' '+name+' retains existing light surface: '+background)
        // The story shell itself has a paper text colour, and the status bar
        // uses secondary text; both should remain legible on their surface.
        assert.ok(ratio(bg,fg)>=4.5,kind+' '+name+' text contrast '+ratio(bg,fg).toFixed(2))
      }
      const [bg,panel,muted,accent,onAccent]=values.tokens.map(rgb)
      assert.ok(ratio(panel,muted)>=4.5,kind+' secondary panel text')
      assert.ok(ratio(panel,accent)>=4.5,kind+' selection accent')
      assert.ok(ratio(accent,onAccent)>=4.5,kind+' primary action text')
      if(theme==='light'){
        assert.deepEqual(values.surfaces.map(([,color])=>rgb(color)),[
          [241,242,237],[228,232,228],[250,249,245],[241,242,237],[241,242,237],[241,242,237]
        ],kind+' original light surface palette')
      }
      console.log(theme,kind,JSON.stringify(values.surfaces))
    }
    if(kind==='article'){
      await page.goto(root+'/#articles')
      await page.getByRole('button',{name:'New article',exact:true}).first().click()
      await editor.getByLabel('Headline',{exact:true}).waitFor()
    }else{
      const index=writingStarters.book.findIndex(s=>s.name[0]==='School code')
      const book=writingDraft('book','UTC','en',index+1)
      await page.goto(root+'/#books')
      await importDocument(page,'book')
      await editor.locator('.ar-scroll[aria-busy=false] .ar-import').waitFor()
      await editor.getByLabel('Book file',{exact:true}).setInputFiles({
        name:'book.verso',mimeType:projectMime,buffer:Buffer.from(await (await writingFile(book)).arrayBuffer())
      })
      await editor.getByLabel('Heading 1',{exact:true}).waitFor()
    }
    await verify(kind)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
