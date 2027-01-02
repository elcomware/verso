import assert from 'node:assert/strict'
import {categoryIcons} from './category-icons.mjs'

// Verify real authored SVG facets and painted contrast, not merely the
// presence of a colour class or a generic lucide icon.
export async function stageArtwork(scope,expected){
  const actual=await scope.locator('svg[data-stage-art]').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0&&!n.closest('button:disabled,[aria-disabled=true]')).map(n=>{
    const paths=[...n.querySelectorAll('[data-facet]')]
    const primary=paths.find(p=>p.dataset.facet==='strong')
    const face=paths.find(p=>p.dataset.facet==='face')
    const raster=n.querySelector('image.sv-stage-raster')
    const painted=raster&&getComputedStyle(raster).display!=='none'
    return {raster:!!painted,kind:n.dataset.stageArt,aria:n.getAttribute('aria-hidden'),focus:n.getAttribute('focusable'),
      primary:primary&&getComputedStyle(primary).fill,face:face&&getComputedStyle(face).fill,
      opaque:primary&&Number(getComputedStyle(primary).fillOpacity),quiet:face&&Number(getComputedStyle(face).fillOpacity)}
  }))
  assert.deepEqual(actual.map(x=>x.kind).sort(),[...expected].sort())
  for(const item of actual){
    assert.equal(item.aria,'true');assert.equal(item.focus,'false')
    if(item.raster)continue // categoryIcons independently decodes and measures painted pixels.
    assert.ok(item.primary&&item.primary!=='none'&&item.face&&item.face!=='none','Real filled object silhouette: '+JSON.stringify(item))
    assert.ok(item.opaque>=.65&&item.quiet<=.25&&item.quiet>0,'Distinct primary and secondary object planes: '+JSON.stringify(item))
  }
  await categoryIcons(scope,expected)
}
