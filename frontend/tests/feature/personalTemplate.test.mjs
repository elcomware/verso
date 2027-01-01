import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, blankPage } from '../../src/features/projects/model.ts'
import { stack } from '../../src/features/layers/layers.ts'
import { copyForSize } from '../../src/features/projects/copyVariants.ts'
import {
  copyDoc,
  customSizes,
  lockedCount,
  photoLocked,
  withStockPhoto,
} from '../../src/features/catalog/personalTemplate.ts'

test('personal templates keep layers locked until an independent unlocked copy is requested', () => {
  const doc = createProject()
  doc.revision = 18
  const page = doc.pages[0]
  page.layers = [
    ...stack(page),
    { id: 'picture', kind: 'image', locked: true, photo: 'data:image/jpeg;base64,AA==' },
  ]
  page.copyOverrides = { story: { fr: { caption: { value: 'Local' } } } }
  const second = blankPage()
  second.layers = stack(second).map((l) => (l.field === 'title' ? { ...l, locked: true } : l))
  doc.pages.push(second)
  const before = structuredClone(doc)
  const locked = copyDoc(doc)
  assert.equal(lockedCount(locked), 2)
  assert.equal(photoLocked(locked.pages[0]), true)
  assert.deepEqual(withStockPhoto(locked.pages[0], 'data:image/jpeg;base64,AQ==', 'Credit'), page)
  const copy = copyDoc(doc, true)
  assert.notEqual(copy.id, doc.id)
  assert.notEqual(copy.id, locked.id)
  assert.equal(copy.revision, 0)
  assert.equal(lockedCount(copy), 0)
  assert.equal(photoLocked(copy.pages[0]), false)
  copy.pages[0] = withStockPhoto(copy.pages[0], 'data:image/jpeg;base64,AQ==', 'Credit')
  assert.equal(copy.pages[0].layers.at(-1).photo, 'data:image/jpeg;base64,AQ==')
  assert.equal(copyForSize(copy.pages[0], 'story', 'fr').caption, 'Local\n\nCredit')
  assert.ok(copy.pages[0].en.caption.endsWith('Credit'))
  copy.pages[1].layers[1].x = 0.7
  copy.pages[0].copyOverrides.story.fr.caption.value = 'Updated'
  assert.deepEqual(doc, before)
  assert.deepEqual(locked.pages, before.pages)
})

test('custom sizes from the current layout, local text and artwork stay available once each', () => {
  const doc = createProject()
  doc.format = 'custom-800x600'
  const page = doc.pages[0]
  page.copyOverrides = {
    'custom-700x500': { en: { body: { value: 'Bring water' } } },
    square: { fr: { label: { value: 'Atelier' } } },
  }
  page.artwork = { sizes: { 'custom-700x500': {}, 'custom-500x900': {} } }
  assert.deepEqual(customSizes(doc), ['custom-800x600', 'custom-700x500', 'custom-500x900'])
})

test('starter placeholder option removes only unlocked image pixels and stale source metadata',async()=>{
  const {withPhotoPlaceholders}=await import('../../src/features/catalog/personalTemplate.ts')
  const {workingHash}=await import('../../src/features/projects/dependencies.ts')
  const doc=createProject(),page=doc.pages[0]
  const original='data:image/jpeg;base64,AA==',locked='data:image/jpeg;base64,AQ==',placeholder='data:image/png;base64,Ag=='
  page.picture=original;page.background={name:'Photo',src:original}
  page.layers=[
    {id:'image',kind:'image',name:'Original',photo:original,x:.2,y:.3,w:.5,h:.4,libraryPack:'Violet Grid',libraryItem:'photo.english-listening'},
    {id:'locked',kind:'image',name:'Locked',photo:locked,locked:true,x:.5,y:.2,w:.3,h:.4},
    {id:'text',kind:'text',name:'Editorial heading',en:'Keep me',fr:'Gardez-moi',x:.1,y:.1,w:.4,h:.2}
  ]
  const entry=async(url,tag)=>({digest:'d'.repeat(64),working:await workingHash(url),revision:1,size:10,mime:'image/jpeg',source:tag,author:'',license:'verify',attribution:'',clearance:'relink'})
  doc.imageSources=[await entry(original,'Original'),await entry(locked,'Locked')]
  const before=structuredClone(doc)
  const result=await withPhotoPlaceholders(doc,placeholder)
  assert.equal(result.pages[0].picture,placeholder)
  assert.equal(result.pages[0].background.src,placeholder)
  const changed=result.pages[0].layers[0]
  assert.equal(changed.photo,placeholder);assert.equal(changed.libraryPack,undefined);assert.equal(changed.libraryItem,undefined)
  assert.deepEqual([changed.x,changed.y,changed.w,changed.h],[.2,.3,.5,.4])
  assert.deepEqual(result.pages[0].layers.slice(1),before.pages[0].layers.slice(1))
  assert.deepEqual(result.imageSources,[before.imageSources[1]])
  assert.deepEqual(doc,before)
})
