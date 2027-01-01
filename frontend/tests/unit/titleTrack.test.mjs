import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject } from '../../src/features/projects/model.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { titleTrack } from '../../src/features/video/titleTrack.ts'

test('authored titles share real visible frame intervals across cuts without creating media',()=>{
  const project=createProject()
  project.locale='fr'
  project.format='square'
  const first=project.pages[0]
  Object.assign(first,{duration:4,timing:{...defaults,fps:24,source:{asset:'sample',seconds:4},overlay:{start:.5,end:3.25}},
    copyOverrides:{square:{fr:{title:{value:'Titre adapté'}}}},
    layers:[
      {id:'headline',kind:'text',field:'title',window:{start:.125,end:.5}},
      {id:'captionlike',kind:'text',fr:'Deuxième',window:{start:.25,end:.875},motion:{startTime:1250,interactionType:'show',exitEffect:'fade_out',exitStart:2500,exitDuration:500}},
      {id:'hidden',kind:'text',fr:'Invisible',hidden:true},
      {id:'empty',kind:'text',fr:' '},
      {id:'image',kind:'image',fr:'Image'},
      {id:'outside',kind:'text',fr:'Trop tard',window:{start:.875,end:1}}
    ]})
  project.pages.push({...first,id:'second',duration:2,timing:{...defaults,fps:30},layers:[
    {id:'only',kind:'text',fr:'Fin',window:{start:.5,end:1}}
  ]})
  const original=JSON.stringify(project)
  assert.deepEqual(titleTrack(project).map(({page,start,end,members})=>[page,start,end,members.map(m=>m.text)]),[
    [first.id,.5,1.25,['Titre adapté']],
    [first.id,1.25,2,['Titre adapté','Deuxième']],
    [first.id,2,3,['Deuxième']],
    ['second',5,6,['Fin']]
  ])
  assert.equal(JSON.stringify(project),original)
  project.locale='en'
  first.en.title=''
  assert.deepEqual(titleTrack(project),[])
})
