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
      if(path.includes('/builtin/templates/'))requested.push(path.split('/').at(-1))
    }}],
  })
  try {
    const {carouselKeys,carousels,collectionAccess,openCollection,slideCover,canOpenCollection}=await vite.ssrLoadModule('/src/features/creative/collections.ts')
    const {policy}=await vite.ssrLoadModule('/src/app/Policy.ts')
    const free=policy('Free'), mini=policy('Mini')
    const editions=['signal','lilac','ledger','citrus','current','atlas','dusk']
    assert.deepEqual(carouselKeys,['violet','coral','indigo',...editions])
    for(const key of ['missing','__proto__','constructor','toString',undefined,['coral']]){
      assert.equal(slideCover(key,0),undefined)
      assert.equal(await openCollection(key,mini),undefined)
    }
    assert.equal(slideCover('indigo',-1),undefined)
    assert.equal(slideCover('indigo',5),undefined)
    const restrictedFree=policy('Free',{free:{'pack.Violet Grid':0,'pack.Coral Noir':0}})
    for(const key of carouselKeys){
      assert.ok(canOpenCollection(key,free))
      if(carousels[key].pack)assert.equal(await openCollection(key,restrictedFree),undefined)
      else assert.ok(canOpenCollection(key,restrictedFree))
      for(const denied of collectionAccess(key)){
        const restricted=policy('Free',{free:{packs:1,'pack.Violet Grid':1,'pack.Coral Noir':1,[denied]:0}})
        assert.equal(await openCollection(key,restricted),undefined,key+' / '+denied)
      }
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

    // Stand in for the browser's text ruler during procedural page fitting.
    const ruler={measureText(s){return {width:Array.from(s).length * Number(this.font.match(/([\d.]+)px/)[1]) * .56}}}
    globalThis.document={createElement:()=>({getContext:()=>ruler})}
    const {pageColours}=await vite.ssrLoadModule('/src/features/brand/templatePalette.ts')
    const {fitPageTemplate}=await vite.ssrLoadModule('/src/features/catalog/pageTemplate.ts')
    const {validLayers}=await vite.ssrLoadModule('/src/features/layers/layers.ts')
    const {layerAccessKeys}=await vite.ssrLoadModule('/src/features/creative/access.ts')
    const kit={name:'Ocean',accent:'#f09b22',ink:'#152b40',paper:'#fcfaf2',font:'Inter',logo:''}
    for(const key of editions){
      const doc=await openCollection(key,free)
      assert.equal(doc.format,['ledger','atlas'].includes(key)?'portrait':'square',key)
      assert.equal(doc.pages.length,key==='citrus'?3:5,key)
      const assets=layerAccessKeys(doc.pages.flatMap(p=>p.layers))
      const access=collectionAccess(key).filter(k=>!k.startsWith('tool.')&&!k.startsWith('template.'))
      assert.deepEqual(assets.sort(),access.sort(),key+' preview must use the same rights as its layers')
      for(const [i,page] of doc.pages.entries()){
        assert.ok(slideCover(key,i),key+' thumbnail '+i)
        assert.ok(page.layers.some(l=>l.kind==='text'),key)
        const before=structuredClone(page)
        const themed=pageColours(page,kit)
        assert.deepEqual(page,before,'Applying a kit must not change the source')
        assert.equal(themed.brand?.name,kit.name,key)
        assert.deepEqual(themed.layers.map(l=>l.photo),before.layers.map(l=>l.photo))
        for(const format of ['portrait','square','landscape']){
          const inserted=fitPageTemplate(themed,doc.format,format,6)
          assert.ok(validLayers(inserted),key+' / '+i+' / '+format)
          assert.deepEqual(layerAccessKeys(inserted.layers),layerAccessKeys(page.layers))
        }
        for(const id of [page.id,...page.layers.map(l=>l.id)]){
          assert.ok(!ids.has(id),key+' / '+id)
          ids.add(id)
        }
      }
    }
  } finally {
    delete globalThis.document
    await vite.close()
  }
})
