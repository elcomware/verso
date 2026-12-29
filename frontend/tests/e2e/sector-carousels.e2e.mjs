import assert from 'node:assert/strict'
import { mkdir,writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'

const url = 'http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out = process.env.STUDIO_RESULTS||'test-results/sector-carousels'
await mkdir(out,{recursive:true})
const bundle=await build({
  stdin:{
    contents:['projects/model','rendering/render','rendering/scene','catalog/guidedProjects',
      'packs/photography','packs/carousels/sectorSequence'].map(s=>"export * from './src/features/"+s+"'").join(';'),
    resolveDir:process.cwd(),
  },
  bundle:true,format:'iife',globalName:'library',loader:{'.jpg':'dataurl'},write:false,
})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage()
  await page.goto(url+'/#create')
  await page.route(url+'/carousel.js',route=>route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text}))
  await page.addScriptTag({url:url+'/carousel.js'})
  const names=await page.evaluate(()=>library.packs.map(p=>p.name))
  assert.equal(names.length,15)
  const issues=[]
  for(const name of names){
    const result=await page.evaluate(async name=>{
      const {fonts,packs,photograph,sectorSequence,importProject,compose,paint,renderBlob}=library
      await fonts
      const asset=packs.find(p=>p.name===name)
      const [first,last]=await Promise.all([photograph(name,false),photograph(name,true)])
      const project=importProject(JSON.stringify(sectorSequence(asset,'en',first,last)))
      const photos=project.pages.flatMap(p=>p.layers.filter(l=>l.kind==='image').map(l=>l.photo))
      const issues=[]
      if(project.pages.length!==5 || photos.length!==2 || !photos.includes(first) || !photos.includes(last))
        issues.push(name+' sequence or photograph count')
      const canvas=document.createElement('canvas'), sheet=document.createElement('canvas')
      sheet.width=5*372
      sheet.height=2*462
      const ctx=sheet.getContext('2d')
      ctx.fillStyle='#dddddb'
      ctx.fillRect(0,0,sheet.width,sheet.height)
      for(const [i,p] of project.pages.entries()){
        for(const [row,lang] of ['en','fr'].entries()){
          const id=[name,lang,i].join('/')
          const model=compose(p,project.format,lang)
          if(!p[lang].alt || !p[lang].caption || !p[lang].title || (i&&!p[lang].body))
            issues.push(id+' empty copy')
          const words=model.items.filter(item=>item.raw)
          for(const [index,a] of words.entries()){
            if(a.size<24 || a.h>a.l.h*model.h+.1)issues.push(id+' readability '+a.l.id+' '+a.size)
            if(a.l.field==='body' && a.size<36)issues.push(id+' small body '+a.size)
            if(a.l.field==='title' && a.size<62)issues.push(id+' small title '+a.size)
            for(const b of words.slice(index+1)){
              if(a.x+a.w>b.x && b.x+b.w>a.x && a.y+a.h>b.y && b.y+b.h>a.y)
                issues.push(id+' type collision '+a.l.id+' / '+b.l.id)
            }
          }
          if(!words.some(item=>item.l.field==='title'))issues.push(id+' no editable title')
          if(i && !words.some(item=>item.l.field==='body'))issues.push(id+' no editable explanation')
          if((i===0 || i===2)!==p.layers.some(l=>l.kind==='image'))issues.push(id+' photo placement')
          if(i===4 && !p.layers.some(l=>l.folderId==='Artwork'))issues.push(id+' missing illustration')
          if(await paint(canvas,p,project.format,lang))issues.push(id+' overflow')
          const bitmap=await createImageBitmap(await renderBlob(canvas))
          if(bitmap.width!==1080 || bitmap.height!==1350)issues.push(id+' export dimensions')
          ctx.drawImage(bitmap,6+i*372,6+row*462,360,450)
          bitmap.close()
        }
      }
      return {issues,proof:sheet.toDataURL('image/png').split(',')[1]}
    },name)
    issues.push(...result.issues)
    await writeFile(out+'/'+name.toLowerCase().replaceAll(' ','-')+'.png',Buffer.from(result.proof,'base64'))
  }
  assert.deepEqual(issues,[])
  console.log('15 editable five-page guides, EN and FR, 150 portrait PNG exports and project round trips passed.')
}finally{await browser.close()}
