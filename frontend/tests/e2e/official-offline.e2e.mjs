import assert from 'node:assert/strict'
import {globSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage()
  await page.route('**/proof.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html></html>'}))
  await page.goto(server.resolvedUrls.local[0]+'proof.html')
  await page.evaluate(async()=>{
    await Promise.all(['/src/style.css','/src/app/shell.css','/src/features/typography/bundled.css'].map(path=>import(path)))
    const modules=['projects/portable','projects/model','catalog/pageTemplate','brand/brand','rendering/scene','rendering/render','layers/elements/draw']
    window.proof=Object.assign({},...await Promise.all(modules.map(path=>import('/src/features/'+path+'.ts'))))
    await window.proof.fonts
  })
  const docs=globSync('../assets/builtin/{templates/{market,atelier}.json,starters/{posters,carousels,infographics,diagrams}/*/project.json}')
  assert.equal(docs.length,6)
  await page.context().setOffline(true)
  for(const file of docs){
    const failures=await page.evaluate(async raw=>{
      const {importProject,fitPageTemplate,compose,contrast,paint,makeBackup,openBackup}=window.proof
      const doc=importProject(raw),issues=[]
      const canvas=document.createElement('canvas')
      for(const locale of ['en','fr'])for(const format of ['square','portrait','landscape','story']){
        const pages=doc.pages.map(p=>fitPageTemplate(p,doc.format,format,p.duration))
        const project={...doc,locale,format,pages}
        const backup=await makeBackup(project)
        const {project:copy}=await openBackup(backup,'open')
        if(JSON.stringify(copy.pages)!==JSON.stringify(pages)||copy.id!==doc.id)throw Error('Backup mismatch')
        for(const p of copy.pages){
          const scene=compose(p,format,locale)
          if(scene.overflow)issues.push([locale,format,scene.overflowLayer])
          const texts=scene.items.filter(i=>i.raw).map(i=>{
            const w=Math.max(...i.rows.map(row=>row.width))
            return {...i,w,x:i.x+(i.w-w)*(i.align==='right'?1:i.align==='center'?.5:0)}
          })
          for(const [index,item] of texts.entries()){
            if(doc.contentType!=='diagram'&&contrast(item.ink,p.fill)<4.5)issues.push([locale,format,item.raw,'contrast'])
            for(const other of texts.slice(index+1)){
              if(Math.min(item.x+item.w,other.x+other.w)>Math.max(item.x,other.x)+1&&
                Math.min(item.y+item.h,other.y+other.h)>Math.max(item.y,other.y)+1)
                issues.push([locale,format,item.raw,other.raw])
            }
          }
          await paint(canvas,p,format,locale,.25)
          if((await new Promise(resolve=>canvas.toBlob(resolve))).size<1000)throw Error('Empty PNG')
        }
      }
      return issues
    },readFileSync(file,'utf8'))
    assert.deepEqual(failures,[],file)
    console.log('Offline fit, backup and PNG:',file)
  }
}finally{await browser.close();await server.close()}
