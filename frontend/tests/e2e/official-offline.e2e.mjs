import assert from 'node:assert/strict'
import {globSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:Number(process.env.STUDIO_PORT)||0},logLevel:'error'})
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
  assert.equal(docs.filter(path=>path.includes('/showcase-')).length,33)
  assert.equal(docs.filter(path=>!path.includes('/showcase-')).length,6)
  // Vite serves source modules here. Supply the exact worker that the production
  // service worker caches so large offline archives can still run in a worker.
  const workers=globSync('dist/assets/archive.worker-*.js')
  assert.equal(workers.length,1)
  assert.ok(readFileSync('dist/offline/worker.js','utf8').includes(workers[0].slice(4)))
  await page.context().route('**/archive.worker.ts*',route=>route.fulfill({
    contentType:'text/javascript',path:workers[0],
  }))
  await page.context().setOffline(true)
  // Layered posters use photography, gradients and roundels behind editable type.
  // Compare actual glyphs with that artwork, not the paper colour or line boxes.
  await page.evaluate(()=>{
    const surface=()=>document.createElement('canvas').getContext('2d',{willReadFrequently:true})
    const background=surface(),glyph=surface()
    const linear=Array.from({length:256},(_,value)=>{
      const n=value/255
      return n<=.04045?n/12.92:((n+.055)/1.055)**2.4
    })
    const luminance=(bytes,i)=>.2126*linear[bytes[i]]+.7152*linear[bytes[i+1]]+.0722*linear[bytes[i+2]]+.05
    window.auditPoster=async(scene,p,format,locale,canvas)=>{
      const {paint,drawScene,load}=window.proof
      const {width,height}=canvas
      await paint(background.canvas,p,format,locale,1,0,'',true,undefined,scene)
      const paper=background.getImageData(0,0,width,height).data
      const foreground=canvas.getContext('2d').getImageData(0,0,width,height).data
      const owner=new Uint16Array(width*height)
      const texts=scene.items.filter(item=>item.raw&&!item.l.hidden)
      if(!texts.length)throw Error('Missing editable type')
      const issues=[]
      glyph.canvas.width=width
      glyph.canvas.height=height
      const sx=width/scene.w,sy=height/scene.h
      for(const [index,item] of texts.entries()){
        // Include italic overhangs and ascenders around every measured text box.
        const x=Math.floor((item.x-item.size)*sx),y=Math.floor((item.y-item.size)*sy)
        const w=Math.ceil((item.w+2*item.size)*sx),h=Math.ceil((item.h+2*item.size)*sy)
        // Draw at the original origin. Moving the baseline even a fraction of
        // a pixel changes font hinting and which antialiased pixels are visible.
        glyph.reset()
        glyph.setTransform(sx,0,0,sy,0,0)
        await drawScene(glyph,{...scene,items:[item]},p,null,load,'')
        const ink=glyph.getImageData(x,y,w,h).data
        let pixels=0,edge=0,covered=0,legible=0
        const collisions=new Map()
        const target=item.size*sx>=(item.bold?18.66:24)?3:4.5
        for(let i=0;i<ink.length;i+=4){
          const alpha=ink[i+3]
          if(alpha<128)continue
          const left=x+(i/4)%w,top=y+Math.floor(i/4/w)
          if(!left||left===width-1||!top||top===height-1)edge++
          const pixel=top*width+left,offset=pixel*4
          pixels++
          const below=owner[pixel]
          if(below)collisions.set(below,(collisions.get(below)??0)+1)
          owner[pixel]=index+1
          const ratio=luminance(ink,i)/luminance(paper,offset)
          if(Math.max(ratio,1/ratio)>=target)legible++
          if(alpha>=250&&Math.max(
            Math.abs(ink[i]-foreground[offset]),Math.abs(ink[i+1]-foreground[offset+1]),
            Math.abs(ink[i+2]-foreground[offset+2]))>10)covered++
        }
        const what=[locale,format,item.raw]
        if(!pixels||edge)issues.push([...what,'missing or clipped ink',edge,pixels])
        for(const [previous,count] of collisions)issues.push([...what,'collision',texts[previous-1].raw,count])
        if(covered)issues.push([...what,'covered',covered,pixels])
        // Allow isolated specular highlights in photographs, but require the
        // contrast target over at least 95% of each individual text layer.
        if(legible<pixels*.95)issues.push([...what,'contrast',legible,pixels,target])
      }
      return issues
    }
  })
  const report=[]
  for(const file of docs){
    const failures=await page.evaluate(async ({raw,poster})=>{
      const {importProject,fitPageTemplate,compose,contrast,paint,makeBackup,openBackup}=window.proof
      const doc=importProject(raw),issues=[]
      const canvas=document.createElement('canvas')
      for(const locale of ['en','fr'])for(const format of ['square','portrait','landscape','story']){
        const pages=doc.pages.map(p=>fitPageTemplate(p,doc.format,format,p.duration))
        const project={...doc,locale,format,pages}
        const backup=await makeBackup(project)
        const {project:copy}=await openBackup(backup,'open')
        if(JSON.stringify(copy.pages)!==JSON.stringify(pages)||copy.id!==doc.id||copy.locale!==locale||copy.format!==format)throw Error('Backup mismatch')
        for(const p of copy.pages){
          const scene=compose(p,format,locale)
          if(scene.overflow)issues.push([locale,format,scene.overflowLayer])
          if(poster){
            canvas.getContext('2d',{willReadFrequently:true})
            await paint(canvas,p,format,locale,1)
            issues.push(...await window.auditPoster(scene,p,format,locale,canvas))
            const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
            if(!png||png.type!=='image/png'||png.size<1000)throw Error('Empty PNG')
            const image=await createImageBitmap(png)
            if(image.width!==canvas.width||image.height!==canvas.height)throw Error('Wrong PNG size')
            image.close()
            continue
          }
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
    },{raw:readFileSync(file,'utf8'),poster:file.includes('/showcase-')})
    if(failures.length){report.push({file,failures});console.error('issue',file,JSON.stringify(failures));continue}
    console.log('Offline fit, backup and PNG:',file)
  }
  assert.deepEqual(report,[])
}finally{await browser.close();await server.close()}
