import assert from 'node:assert/strict'
import test from 'node:test'
import {createProject,clonePage,importProject} from '../../src/features/projects/model.ts'
import {captionFormattingFor,writeCaptionFormatting} from '../../src/features/publishing/manualCaptionFormatting.ts'
const bold=[{mark:'bold',text:'Aïcha'},{mark:'text',text:' 🌿'}]
test('Manual caption formatting survives portable copies, is scoped, and never decorates different text',()=>{
 const p=createProject(),page=p.pages[0]
 page.en.caption='Aïcha 🌿'
 page.channelCaptions={en:{linkedin:'Aïcha 🌿'}}
 Object.assign(page,writeCaptionFormatting(page,'en','portrait',undefined,bold))
 Object.assign(page,writeCaptionFormatting(page,'en','square','linkedin',bold))
 const reopened=importProject(JSON.stringify(p)).pages[0]
 assert.deepEqual(captionFormattingFor(reopened,'en','portrait',undefined,'Aïcha 🌿'),bold)
 assert.deepEqual(captionFormattingFor(reopened,'en','square','linkedin','Aïcha 🌿'),bold)
 assert.deepEqual(captionFormattingFor(reopened,'en','landscape','linkedin','Aïcha 🌿'),bold)
 assert.equal(captionFormattingFor(reopened,'en','square',undefined,'Aïcha 🌿'),undefined)
 assert.equal(captionFormattingFor(reopened,'fr','portrait',undefined,'Aïcha 🌿'),undefined)
 assert.equal(captionFormattingFor(reopened,'en','portrait',undefined,'Different'),undefined)
 const copied=clonePage(reopened)
 const cleared={...copied,...writeCaptionFormatting(copied,'en','portrait',undefined)}
 assert.equal(captionFormattingFor(cleared,'en','portrait',undefined,'Aïcha 🌿'),undefined)
 assert.deepEqual(captionFormattingFor(reopened,'en','portrait',undefined,'Aïcha 🌿'),bold)
})
test('Only bounded text-only emphasis with valid language and size/channel keys enters a project',()=>{
 const p=createProject()
 for(const invalid of [{},{en:{}},{es:{'format:portrait':bold}},{en:{'channel:unknown':bold}},{en:{'format:custom-0x0':bold}},{en:{'format:portrait':[{mark:'html',text:'<script>'}]}},{en:{'format:portrait':[{mark:'bold',text:'👋'.repeat(2001)}]}},{en:{'format:portrait':[{mark:'bold',text:''}]}},{en:{'format:portrait':[{mark:'bold',text:'a',html:'<b>'}]}}]){
  p.pages[0].captionFormatting=invalid
  assert.throws(()=>importProject(JSON.stringify(p)),/formatting/i)
 }
 delete p.pages[0].captionFormatting
 assert.doesNotThrow(()=>importProject(JSON.stringify(p)))
})
