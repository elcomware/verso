import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises'
import {basename} from 'node:path'
import {createHash} from 'node:crypto'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
const modelFile=process.env.STUDIO_PRIVATE_MODEL||'tests/fixtures/growth.glb'
const modelName=basename(modelFile),sha=createHash('sha256').update(await readFile(modelFile)).digest('hex')
await mkdir(out,{recursive:true})
const b=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,args:['--enable-unsafe-swiftshader']})
try{
 const page=await b.newPage({viewport:{width:1480,height:960},serviceWorkers:'block',colorScheme:'dark'})
 page.setDefaultTimeout(25000)
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const btn=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
 await page.goto(base+'/#videos')
 await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click()
 await page.locator('.vm-modes [data-mode="3d"]').click()
 const input=page.locator('input[accept=".glb,.gltf"]')
 await input.evaluate(el=>el.addEventListener('change',e=>{window.privateModelForTest=e.target.files[0]},{capture:true,once:true}))
 await input.setInputFiles(modelFile)
 const dialog=page.getByRole('dialog',{name:'Import a 3D model'})
 await dialog.locator('img').waitFor()
 await dialog.locator('img').evaluate(img=>img.decode())
 await page.screenshot({path:out+'/import.png'})
 await btn('Add model',dialog).click()
 await page.locator('.model-controls .vm-model-identity').getByText(modelName,{exact:true}).waitFor()
 await saveLocal(page,false)
 const id=await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
 const doc=await (await page.request.get(base+'/api/projects/'+id)).json()
 const model=doc.pages[0].timing.model
 assert.equal(model.asset,sha)
 console.log('Actual model import and persisted metadata',model.name,model.asset)
 const names=(await readdir('dist/assets')).filter(n=>/^render-.*\.js$/.test(n))
 const moduleName=await page.evaluate(async({base,names})=>{
   for(const name of names){const mod=await import(base+'/assets/'+name);if(mod.modelPlayer)return name}
 },{base,names})
 assert.ok(moduleName)
 const result=await page.evaluate(async({base,moduleName,model})=>{
  const {modelPlayer}=await import(base+'/assets/'+moduleName)
  const p=modelPlayer(),file=window.privateModelForTest
  const canvases=[]
  for(const cpu of [false,true]){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=512
   const ctx=canvas.getContext('2d')
   const draw=await p.frame('private',async()=>file,{...model,x:50,y:50,size:96},0,1,cpu)
   draw(ctx,512,512)
   canvases.push(canvas)
  }
  const a=canvases[0].getContext('2d').getImageData(0,0,512,512).data
  const b=canvases[1].getContext('2d').getImageData(0,0,512,512).data
  let total=0,n=0,opaque=0
  for(let i=0;i<a.length;i+=4){if(a[i+3]>200)opaque++;if(a[i+3]>200&&b[i+3]>200){for(let ch=0;ch<3;ch++){total+=Math.abs(a[i+ch]-b[i+ch]);n++}}}
  p.dispose()
  return {difference:total/n,opaque,pngs:canvases.map(c=>c.toDataURL('image/png'))}
 },{base,moduleName,model})
 for(let i=0;i<2;i++)await writeFile(out+'/'+(i?'adaptive':'full')+'.png',Buffer.from(result.pngs[i].split(',')[1],'base64'))
 console.log('Exact material path difference',result.difference,'opaque pixels',result.opaque)
 assert.ok(result.opaque>1000)
 assert.ok(result.difference<1,'Adaptive preview must preserve actual GLB textures, not replace them with flat surfaces')
}finally{await b.close()}
