// Render the actual editable objects and inspect measured text, independently of gallery thumbnails.
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/content-art'
await mkdir(out,{recursive:true})
const proof=await build({
  stdin:{contents:['features/projects/model','features/rendering/scene','features/rendering/render','features/catalog/Art','features/catalog/catalog','features/catalog/guidedProjects','features/catalog/diagrams'].map(p=>"export * from './src/"+p+"'").join(';'),resolveDir:process.cwd()},
  bundle:true,format:'iife',globalName:'collection',loader:{'.jpg':'dataurl'},write:false,
})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage()
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
try{
  await page.goto(base+'/#home')
  await page.route(base+'/scope.js',r=>r.fulfill({contentType:'text/javascript',body:proof.outputFiles[0].text}))
  await page.addScriptTag({url:base+'/scope.js'})
  const result=await page.evaluate(async()=>{
    const {buildDesign,gallery,materialize,sampleBrand,editorial,procedureNames,presets,fonts,compose,paint,importProject,formats}=collection
    await fonts
    const images={}, failures=[]
    let count=0
    const c=document.createElement('canvas')
    async function check(key,project){
      const {format}=project
      if(format==='portrait')importProject(JSON.stringify(project))
      for(const [i,p] of project.pages.entries())for(const lang of ['en','fr']){
        const id=[key,i,lang,format].join('-')
        const scene=compose(p,format,lang)
        const text=scene.items.filter(o=>o.l.kind==='text'&&o.raw&&!o.l.hidden)
        if(scene.overflow)failures.push(id+' overflow '+scene.overflowLayer)
        for(const [a,first] of text.entries())for(const other of text.slice(a+1)){
          if(first.x<other.x+other.w-1&&other.x<first.x+first.w-1&&first.y<other.y+other.h-1&&other.y<first.y+first.h-1)
            failures.push(id+' overlap '+first.l.id+' / '+other.l.id)
        }
        if(!p[lang].caption || !p[lang].alt)failures.push(id+' missing caption or alt text')
        if(format==='portrait'||format==='cover'){
          await paint(c,p,format,lang,.36)
          images[id]=c.toDataURL('image/jpeg',.94)
        }
        count++
      }
    }
    for(let i=1;i<=9;i++){
      const sample=collection.diagram(i,collection.kinds[i],collection.entries(i,false),11)
      await check('diagram'+i,sample)
      const translated=collection.diagram(i,collection.frenchKinds[i],collection.entries(i,true),11,undefined,'fr')
      if(translated.pages[0].fr.title!==collection.frenchKinds[i] ||
        translated.pages[0].en.caption!==sample.pages[0].en.caption)failures.push('Diagram language '+i)
      const custom=collection.diagram(i,'Exemple de processus',collection.entries(i,false).map(()=> 'W'.repeat(42)),11)
      for(const lang of ['en','fr'])if(compose(custom.pages[0],'portrait',lang).overflow)failures.push('Custom text overflow '+i)
    }
    for(const format of Object.keys(formats)){
      for(const [id,,,n] of gallery)if(!['film','running'].includes(id)){
        const d=await buildDesign(id,format)
        if(d.pages.length!==n)failures.push(id+' count')
        await check(id,d)
      }
      const common={format,pack:editorial,kit:sampleBrand(editorial),picture:''}
      for(const kind of Object.keys(procedureNames)){
        const graphic=materialize({...common,kind,title:procedureNames[kind],rows:presets[kind]},false)
        const fr=materialize({...common,kind,...collection.coastalFrench[kind]},false)
        const p=graphic.pages[0]
        if(fr.locale!=='fr'||fr.pages[0].en.title!==p.en.title||p.fr.title!==collection.coastalFrench[kind].title)
          failures.push(kind+' localisation')
        if(kind==='Data'){
          const width=id=>p.layers.find(l=>l.id===id).w
          for(const [i,row] of presets[kind].entries()){
            if(Math.abs(width('Bar-'+i)/width('Track-'+i)*100-Number(row.detail))>.001)
              failures.push('Inaccurate bar '+i)
          }
        }
        await check(kind,graphic)
        const custom=materialize({...common,kind,title:'Ma publication',rows:presets[kind]},false)
        if(custom.pages[0].fr.title!=='Ma publication')failures.push('Overwrote custom brief')
      }
      await check('guided',materialize({...common,title:editorial.title,rows:editorial.copy.map(label=>({label,detail:''}))},true))
    }
    c.width=0
    return {images,failures,count}
  })
  for(const [id,data] of Object.entries(result.images))await writeFile(out+'/'+id+'.jpg',Buffer.from(data.split(',')[1],'base64'))
  await writeFile(out+'/report.json',JSON.stringify({failures:result.failures,errors,count:result.count},null,2))
  console.log(result.count,'localized artwork layouts,',result.failures.length,'failures',result.failures.slice(0,12))
  assert.deepEqual(errors,[])
  assert.equal(result.failures.length,0)
}finally{await browser.close()}
