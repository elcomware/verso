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
}
