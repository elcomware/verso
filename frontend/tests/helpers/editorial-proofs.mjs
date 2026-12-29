import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

// Exercise the shipping compositor, font files and file importer in the browser.
export async function editorialProofs(page, out){
  const code=await build({
    stdin:{contents:['projects/model','rendering/render','rendering/scene','catalog/guidedProjects','packs/posts/editorialPost','packs/photography']
      .map(path=>"export * from './src/features/"+path+"'").join(';'),resolveDir:process.cwd()},
    bundle:true,format:'iife',globalName:'postProofs',loader:{'.jpg':'dataurl'},write:false,
  })
  const url=new URL('/post-proof.js',page.url()).href
  await page.route(url,route=>route.fulfill({contentType:'text/javascript',body:code.outputFiles[0].text}))
  await page.addScriptTag({url})
  const {issues,count,sheets}=await page.evaluate(async()=>{
    const {formats,fonts,packs,compose,paint,importProject,editorialPost,photograph,featuredPost}=postProofs
    await fonts
    const canvas=document.createElement('canvas')
    const pages={}
    const issues=[]
    let count=0
    for(const [index,pack] of packs.entries()){
      const {second,dark:initial}=featuredPost(pack.name)
      const photo=await photograph(pack.name,second)
      for(const mode of ['photo','type']){
        for(const format of Object.keys(formats)){
          const design=editorialPost(pack,format,'en',initial,mode==='photo'?photo:'',second)
          const page=importProject(JSON.stringify(design)).pages[0]
          const hasImage=page.layers.some(l=>l.kind==='image')
          if(hasImage!==(mode==='photo'))issues.push([pack.name,mode,'image'])
          for(const lang of ['en','fr']){
            const scene=compose(page,format,lang)
            const key=[pack.name,mode,format,lang]
            count++
            if(scene.overflow)issues.push([...key,'overflow',scene.overflowLayer])
            if(!page[lang].caption.trim() || !page[lang].alt.trim())issues.push([...key,'copy'])
            const boxes=scene.items.filter(i=>i.l.kind==='text')
            for(const item of boxes){
              const {x,y,w,h,l}=item
              if(h>l.h*scene.h+.15 || x+w>scene.w+1 || y+h>scene.h+1)issues.push([...key,'bounds',l.id])
              for(const b of boxes)if(b!==item&&b.x<x+w&&b.x+b.w>x&&b.y<y+h&&b.y+b.h>y)
                issues.push([...key,'collision',l.id,b.l.id])
            }
            if(format!=='portrait')continue
            const id=mode+'-'+lang
            const sheet=pages[id]??=document.createElement('canvas')
            if(!index){sheet.width=1620;sheet.height=1215}
            await paint(canvas,page,format,lang,.288)
            sheet.getContext('2d').drawImage(canvas,(index%5)*324+6,Math.floor(index/5)*405+7)
          }
        }
      }
    }
    return {count,issues,sheets:Object.entries(pages).map(([id,cv])=>[id,cv.toDataURL('image/jpeg',.94)])}
  })
  for(const [id,src] of sheets)await writeFile(out+'/'+id+'.jpg',Buffer.from(src.split(',')[1],'base64'))
  assert.equal(count,420)
  assert.deepEqual(issues,[])
  console.log(count+' editable posts checked, 60 rendered proofs.')
}
