import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { imageMaterial, packMaterial, materialCategory } from '../../src/ui/creativeMaterial.ts'
test('Library colour is a stable authored content category, never source/rights/status',()=>{
  assert.equal(imageMaterial('Photo'),'photo')
  assert.equal(imageMaterial('Background'),'background')
  assert.equal(packMaterial(3,[]),'photo')
  assert.equal(packMaterial(2,['component']),'collection')
  assert.equal(packMaterial(0,['pattern','pattern']),'pattern')
  assert.equal(packMaterial(0,['component']),'components')
  assert.equal(packMaterial(0,['component','pattern']),'components')
  assert.equal(packMaterial(0,[]),'collection')
  assert.deepEqual(['photo','background','pattern','components','collection'].map(materialCategory),
    ['media','infographic','infographic','templates','packs'])
})

test('The actual palette gives category labels and neutral text at least 4.5:1 on material washes in both themes',()=>{
  const css=readFileSync(new URL('../../src/app/verso.css',import.meta.url),'utf8')
  const panels=css.split(":root[data-theme='dark'] {")
  const color=(section,key)=>{
    const raw=section.match(new RegExp('--'+key+':(#(?:[a-f0-9]{6}|[a-f0-9]{3}));','i'))?.[1].slice(1)
    assert.ok(raw,key)
    const full=raw.length===3?[...raw].map(c=>c+c).join(''):raw
    return [0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255)
  }
  const luminance=rgb=>rgb.reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),0)
  const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05)
  for(const section of panels.slice(0,2)){
    const panel=color(section,'sv-paper'),ink=color(section,'sv-ink')
    for(const role of ['diagram','infographic','carousel','book']){
      const hue=color(section,'sv-category-'+role)
      for(const amount of [.08,.10,.12]){
        const wash=hue.map((c,n)=>c*amount+panel[n]*(1-amount))
        assert.ok(contrast(hue,wash)>=4.5,role+' category label')
        assert.ok(contrast(ink,wash)>=4.5,role+' neutral text')
      }
    }
  }
})
