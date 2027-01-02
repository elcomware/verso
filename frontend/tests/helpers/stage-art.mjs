import assert from 'node:assert/strict'
import {categoryIcons} from './category-icons.mjs'

// Verify real authored SVG facets and painted contrast, not merely the
// presence of a colour class or a generic lucide icon.
export async function stageArtwork(scope,expected){
  const actual=await scope.locator('svg[data-stage-art]').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0&&!n.closest('button:disabled,[aria-disabled=true]')).map(n=>{
    const visible=p=>p.getBoundingClientRect().width>0&&p.getBoundingClientRect().height>0&&
      getComputedStyle(p).display!=='none'&&getComputedStyle(p).visibility!=='hidden'
    const paths=[...n.querySelectorAll('[data-facet]')].filter(visible)
    const primary=paths.find(p=>p.dataset.facet==='strong')
    const face=paths.find(p=>p.dataset.facet==='face')
    const material=n.dataset.stageMaterial==='true'
    const gradients=[...n.querySelectorAll('linearGradient')]
    const painted=[...n.querySelectorAll('[data-material]')].filter(visible).map(p=>{
      const paint=p.style.getPropertyValue('--stage-material-paint')
      const id=paint.match(/url\(#(.+)\)/)?.[1]
      return {fill:getComputedStyle(p).fill,id,
        owned:gradients.some(g=>g.id===id&&new Set([...g.querySelectorAll('stop')].map(stop=>getComputedStyle(stop).stopColor)).size>=2)}
    })
    return {raster:n.querySelectorAll('image').length,material,painted,unique:gradients.every(g=>document.querySelectorAll('#'+CSS.escape(g.id)).length===1),
      kind:n.dataset.stageArt,aria:n.getAttribute('aria-hidden'),focus:n.getAttribute('focusable'),
      primary:primary&&getComputedStyle(primary).fill,face:face&&getComputedStyle(face).fill,
      opaque:primary&&Number(getComputedStyle(primary).fillOpacity),quiet:face&&Number(getComputedStyle(face).fillOpacity)}
  }))
  assert.deepEqual(actual.map(x=>x.kind).sort(),[...expected].sort())
  for(const item of actual){
    assert.equal(item.aria,'true');assert.equal(item.focus,'false')
    assert.equal(item.raster,0,'Actual stage object is purely vector, not a hidden fallback')
    if(['write','design','video','publish'].includes(item.kind)){
      assert.equal(item.material,true)
      assert.ok(item.unique&&item.painted.length>=4&&item.painted.every(p=>p.owned&&p.fill.startsWith('url(')),
        'Real visible material planes use unique inline SVG gradients: '+JSON.stringify(item))
    }
    assert.ok(item.primary&&item.primary!=='none'&&item.face&&item.face!=='none','Real filled object silhouette: '+JSON.stringify(item))
    assert.ok(item.opaque>=.65&&item.quiet<=.25&&item.quiet>0,'Distinct primary and secondary object planes: '+JSON.stringify(item))
  }
  await categoryIcons(scope,expected)
  if(await scope.page().locator('html').getAttribute('data-theme')==='dark'){
    for(const item of actual.filter(i=>i.material))await darkStageArtwork(scope.locator('svg[data-stage-art="'+item.kind+'"]').first())
  }
}

// Read the actual painted 20px element screenshot, not a reconstructed SVG
// or a gradient placeholder. This catches pale filled areas and lost edges.
export async function darkStageArtwork(icon){
  const stats=await icon.evaluate(n=>{
    const c=document.createElement('canvas');c.width=c.height=1
    const ctx=c.getContext('2d',{willReadFrequently:true})
    const lum=colour=>{
      ctx.clearRect(0,0,1,1);ctx.fillStyle=colour;ctx.fillRect(0,0,1,1)
      return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255)
        .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)
    }
    const roles=Object.fromEntries([...n.querySelectorAll('[data-stage-gradient]')].map(g=>[g.dataset.stageGradient,
      [...g.querySelectorAll('stop')].map(s=>lum(getComputedStyle(s).stopColor))]))
    const primary=n.querySelector('[data-facet=strong]')
    return {kind:n.dataset.stageArt,roles,fill:primary?getComputedStyle(primary).fill:null,
      solid:primary&&!getComputedStyle(primary).fill.startsWith('url(')?lum(getComputedStyle(primary).fill):null}
  })
  if(Object.keys(stats.roles).length){
    const all=Object.values(stats.roles).flat()
    const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
    const paper=mean(stats.roles.paper),pigment=mean(stats.roles.pigment)
    assert.ok(Math.max(...all)<.48,'Dark material stops must not become pastel/white: '+JSON.stringify(stats))
    assert.ok((pigment+.05)/(paper+.05)>=1.35,'Actual paper and pigment planes remain distinct: '+JSON.stringify(stats))
  }else{
    assert.ok(stats.solid!==null&&stats.solid<.25,'Doodle/2D fill uses a restrained dark pigment: '+JSON.stringify(stats))
  }
  const png=await icon.screenshot({animations:'disabled',scale:'css'})
  const pixels=await icon.page().evaluate(async base64=>{
    const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode()
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0)
    const raw=ctx.getImageData(0,0,c.width,c.height).data
    const lum=rgb=>rgb.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)
    const background=lum([...raw.slice(0,3)])
    let bright=0,contrast=0
    const tones=new Set()
    for(let i=0;i<raw.length;i+=4){
      const rgb=[raw[i],raw[i+1],raw[i+2]],l=lum(rgb)
      if(l>.72)bright++
      if((Math.max(background,l)+.05)/(Math.min(background,l)+.05)>=3){contrast++;tones.add(rgb.map(v=>v>>4).join(','))}
    }
    return {bright,contrast,tones:tones.size,width:c.width,height:c.height}
  },png.toString('base64'))
  assert.ok(pixels.width>=18&&pixels.height>=18,'Verify genuine visible stage icon at desktop size')
  assert.ok(pixels.bright<=2&&pixels.contrast>=10&&pixels.tones>=3,'Restrained actual dark pixels retain distinct visible edges: '+JSON.stringify({kind:stats.kind,pixels,stats}))
}
