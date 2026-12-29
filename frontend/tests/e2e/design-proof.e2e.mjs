import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { loadComposition } from '../helpers/composition.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try {
  const page=await browser.newPage()
  await loadComposition(page,url)
  const result=await page.evaluate(async()=>{
    const issues=[]
    const proof=document.createElement('canvas')
    proof.getContext('2d',{willReadFrequently:true})
    const test=async project=>art.proofContrast(project,proof,()=>false)
    let pages=0, proposals=0
    for(const item of art.packs){
      for(const kind of ['poster','carousel','infographic','diagram']){
        for(const style of ['editorial','vintage','modern','bold']){
          const req={item,kind,style,locale:'fr'}
          const layouts=new Set()
          for(let slot=0;slot<4;slot++){
            const alternate=slot%2===0
            const photo=kind==='poster'?{src:await art.photograph(item.name,alternate),alternate}:undefined
            const option=art.propose(req,0,slot,false,photo)
            const name=[item.name,kind,style,slot].join('/')
            if(!option){issues.push(name+' rejected');continue}
            const project=art.importProject(JSON.stringify(option.project))
            if(!await test(project))issues.push(name+' contrast')
            const first=project.pages[0]
            if(photo&&first.layers.filter(l=>l.kind==='image'&&l.photo===photo.src).length!==1)
              issues.push(name+' photo')
            if(kind==='diagram'&&option.r.layout===1&&!first.layers.some(l=>l.elementId===228))
              issues.push(name+' decision')
            if(project.contentType!==kind)issues.push(name+' type')
            layouts.add(option.r.layout)
            pages+=project.pages.length
            proposals++
          }
          if(layouts.size!==4)issues.push(item.name+' repeated layout')
        }
      }
    }
    const {project}=art.propose({item:art.packs[0],kind:'diagram',locale:'en',style:'modern'},0,1)
    const page=project.pages[0]
    const title=page.layers.find(l=>l.field==='title')
    title.ink=page.fill
    if(await test(project))issues.push('invisible headline accepted')
    title.size=8
    if(art.readableLayout(art.compose(page,'portrait','fr')))issues.push('tiny headline accepted')
    title.size=58
    page.layers.push({...title,id:'collision'})
    if(art.readableLayout(art.compose(page,'portrait','en')))issues.push('collision accepted')
    return {issues,pages,proposals}
  })
  assert.deepEqual(result.issues,[])
  console.log(result.proposals,'project round trips and',result.pages*2,'bilingual page proofs passed')
} finally { await browser.close() }
