import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {allows,catalogue,pathTo} from '../../src/features/plans/catalogue.ts'
import {priceLink} from '../../src/features/plans/checkout.ts'
import {plans} from '../../src/features/plans/plans.ts'

test('Every explicit control or option family has a bilingual catalogue entry',()=>{
  const src=fileURLToPath(new URL('../../src',import.meta.url))
  for(const file of readdirSync(src,{recursive:true}).filter(k=>k.endsWith('.tsx'))){
    const code=readFileSync(join(src,file),'utf8')
    for(const [,key] of code.matchAll(/\s(?:access|data-access)=["']([\w.-]+)["'](?!\+)/g)){
      assert.ok(catalogue.has(key)||Array.from(catalogue.keys()).some(k=>k.startsWith(key+'.')),file+' '+key)
    }
  }
  for(const {key,en,fr} of catalogue.values()){
    assert.ok(en.trim()&&fr.trim(),key)
    for(const id of pathTo(key))assert.ok(catalogue.has(id),id)
  }
})

test('New profiles inherit the requested defaults, including whole art and animation groups',()=>{
  assert.equal(allows('Ultimate','object.unregistered'),false)
  assert.equal(allows('Free','background.12'),true)
  const sample={'publish.schedule':0,'motion.effect.fade':0,'sync.projects':0,'pack.Coral Noir':0,
    articles:1,wizard:1,'sync.google':1,'export.mp4':2,'object.191':3,'object.232':3,'motion.effect.draw_trace':3}
  for(const [key,min] of Object.entries(sample)){
    assert.ok(catalogue.has(key),key)
    plans.forEach((plan,i)=>assert.equal(allows(plan,key),i>=min,plan+' '+key))
  }
  const free={free:{'object.191':1,'art.illustrations':0,'publish.schedule':0,'publish.manual':1}}
  assert.equal(allows('Free','object.191',free),false)
  assert.equal(allows('Free','publish.schedule',free),false)
  assert.equal(allows('Free','publish.manual',free),true)
  assert.equal(allows('Mini','articles',free),false)
  assert.equal(allows('Free','articles',{free:{}}),false)
  assert.equal(allows('Ultimate','articles',{ultimate:{articles:0}}),false)
  assert.equal(allows('Ultimate','articles',undefined,undefined,'Free',()=>false),false)
})
test('Only a verified, matching subscription offer can be opened on an eligible device',()=>{
  const urls={mini:'https://checkout.freemius.com/product/12/plan/11/',max:'https://checkout.freemius.com/product/12/plan/12/',ultimate:'https://checkout.freemius.com/product/12/plan/13/'}
  const status={configured:true,accountEnabled:true,signedIn:true,checkouts:urls}
  for(const plan of plans.slice(1))assert.equal(priceLink(status,'Free',plan,true),urls[plan.toLowerCase()])
  for(const change of [{sandbox:true},{device:'ios'},{device:'android'},{activated:true},{preview:true},{configured:false},{signedIn:false},
    {checkouts:{}},{checkouts:{...urls,mini:urls.max}},{checkouts:{mini:urls.mini+'?other'}}]){
    assert.equal(priceLink({...status,...change},'Free','Mini',true),undefined)
  }
  assert.equal(priceLink(status,'Free','Mini',false),undefined)
  assert.equal(priceLink(status,'Mini','Mini',true),undefined)
  assert.equal(priceLink(status,'Max','Mini',true),undefined)
  assert.equal(priceLink(status,'Free','Free',true),undefined)
  const old={configured:true,checkoutTier:'max',checkout:urls.max}
  assert.equal(priceLink(old,'Free','Max',true,true),urls.max)
  assert.equal(priceLink(old,'Free','Ultimate',true,true),undefined)
})
