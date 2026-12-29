import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Vite resolves the same lazy JSON recipes and inline photo imports as the app.
// No HTTP listener, account data, or local workspace is required.
test('carousel loaders select only their own album and recheck access while loading', async () => {
  const requested=[]
  const vite=await createServer({
    configFile:false,logLevel:'silent',server:{middlewareMode:true,watch:null,hmr:false},
    optimizeDeps:{noDiscovery:true},
    plugins:[{name:'observe-templates',load(path) {
      if(path.includes('/creative/assets/'))requested.push(path.split('/').at(-1))
    }}],
  })
  try {
    const {carouselKeys,openCollection,slideCover,canOpenCollection}=await vite.ssrLoadModule('/src/features/creative/collections.ts')
    const {policy}=await vite.ssrLoadModule('/src/app/Policy.ts')
    const free=policy('Free'), mini=policy('Mini')
    assert.deepEqual(carouselKeys,['violet','coral','indigo'])
    for(const key of ['missing','__proto__','constructor','toString',undefined,['coral']]){
      assert.equal(slideCover(key,0),undefined)
      assert.equal(await openCollection(key,mini),undefined)
    }
    assert.equal(slideCover('indigo',-1),undefined)
    assert.equal(slideCover('indigo',5),undefined)
    const restrictedFree=policy('Free',{free:{'pack.Violet Grid':0,'pack.Coral Noir':0}})
    for(const key of carouselKeys){
      assert.ok(canOpenCollection(key,free))
      assert.equal(await openCollection(key,restrictedFree),undefined)
    }
    for(const denied of ['projects.write','assets.read','tool.templates','tool.graphics','pack.Violet Grid']){
      const restricted={...mini,can:k=>k!==denied,enabled:k=>k!==denied}
      assert.equal(await openCollection('indigo',restricted),undefined)
    }
    assert.deepEqual(requested,[], 'Locked covers must not load editable recipes or photos')
    let rights=mini
    const pending=openCollection('indigo',mini,()=>rights)
    rights=restrictedFree
    assert.equal(await pending,undefined)
    assert.deepEqual(requested,['indigo.json'],'Access loss during the recipe import stops before media')
    const first=await openCollection('indigo',free)
    const second=await openCollection('indigo',{...mini,fr:true})
    assert.equal(first.name,'Indigo Wave')
    assert.equal(first.pages.length,5)
    assert.equal(second.locale,'fr')
    assert.ok(!requested.includes('coral.json'))
    assert.ok(!requested.includes('violet.json'))
    const ids=new Set()
    for(const doc of [first,second]){
      assert.ok(!ids.has(doc.id))
      ids.add(doc.id)
      for(const [index,p] of doc.pages.entries()){
        assert.equal(p.edition,'indigo-wave')
        assert.ok(slideCover('indigo',index))
        assert.ok(p.layers.every(l=>l.libraryPack==='Violet Grid'))
        for(const key of [p.id,...p.layers.map(l=>l.id)]){
          assert.ok(!ids.has(key),key)
          ids.add(key)
        }
      }
      for(const locale of ['en','fr']){
        assert.ok(doc.pages[0][locale].caption)
        assert.ok(doc.pages.every(p=>p[locale].caption===doc.pages[0][locale].caption))
        assert.ok(doc.pages.every(p=>p[locale].alt))
        assert.equal(new Set(doc.pages.map(p=>p[locale].alt)).size,5)
      }
    }
    assert.deepEqual(first.pages[0].en,second.pages[0].en)
    assert.deepEqual(first.pages[0].fr,second.pages[0].fr)
    assert.notEqual(first.pages[0].en.title,first.pages[0].fr.title)
  } finally {
    await vite.close()
  }
})
