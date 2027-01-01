import test from 'node:test'
import assert from 'node:assert/strict'
import { selectionPaints, replaceGroupPaint, samePaint } from '../../src/features/layers/selectionPaint.ts'

const samples=layers=>layers.map(l=>({l,ink:l.ink ?? '#101030'}))
const shape={id:'base', kind:'box',ink:'#101030'}
const title={id:'title',kind:'text',ink:'#ffffff',textBackground:'#101030',runs:{
  en:[{from:0,to:3,ink:'#ffffff',bold:true},{from:4,to:6,highlight:'#101030'}],
  fr:[{from:0,to:9,ink:'#101030',italic:true}],
}}
const pin={id:'pin',kind:'box',decoration:'capsule',ink:'#101030',elementPaper:'#bb1920'}
const photo={id:'portrait',kind:'image'}

test('single-layer colours expose editable gradient centres and borders but skip photos and hidden fills',()=>{
  const channels=l=>selectionPaints(samples([l]),false).map(s=>s.targets[0].field)
  assert.deepEqual(channels(photo),[])
  assert.deepEqual(channels(title),['ink','textBackground'])
  assert.deepEqual(channels(pin),['ink','elementPaper'])
  assert.deepEqual(channels({...pin,outlineOnly:true,strokeWidth:2}),['strokeInk'])
  assert.deepEqual(channels({...shape,strokeWidth:2}),['ink','strokeInk'])
  assert.deepEqual(channels({...pin,kind:'element',decoration:undefined}),['ink','elementPaper'])
})

test('replacing a group colour only touches exact matches and respects both language spans and locks',()=>{
  const inside=[shape,title,pin,photo], outside={...shape,id:'elsewhere'}
  const layers=[...inside,outside], initial=structuredClone(layers)
  const items=samples(inside)
  const swatches=selectionPaints(items,true)
  assert.deepEqual(swatches.map(s=>s.hex),['#101030','#FFFFFF','#BB1920'])
  const next=replaceGroupPaint(layers,items,swatches[0],'#FFFFFF')
  assert.equal(next[1].textBackground,'#FFFFFF')
  assert.deepEqual(next[1].runs.en[0],title.runs.en[0])
  assert.deepEqual(next[1].runs.fr[0],{...title.runs.fr[0],ink:'#FFFFFF'})
  assert.equal(next[1].runs.en[1].highlight,'#FFFFFF')
  assert.equal(next[2].elementPaper,pin.elementPaper)
  assert.equal(next[3],photo)
  assert.equal(next[4],outside)
  assert.deepEqual(layers,initial)
  const collapsed=samples(next.slice(0,-1))
  assert.ok(samePaint(swatches[0],selectionPaints(collapsed,true)[0]))
  const moved=replaceGroupPaint(next,collapsed,swatches[0],'#165645')
  assert.equal(moved[1].textBackground,'#165645')
  assert.equal(moved[1].ink,'#ffffff')
  assert.equal(moved[1].runs.en[0].ink,'#ffffff')
  assert.equal(replaceGroupPaint(layers,samples([{...shape,locked:true},title,pin]),swatches[0],'#456789'),undefined)
  assert.equal(replaceGroupPaint(layers,items,swatches[0],'red'),undefined)
  assert.equal(replaceGroupPaint(layers,samples([shape,title]),swatches[0],'#456789'),undefined)
})

test('changing only a fill retains the visible automatic border',()=>{
  const layers=[{...pin,strokeWidth:3}]
  const items=samples(layers)
  const [fill,border]=selectionPaints(items,true)
  const result=replaceGroupPaint(layers,items,fill,'#FEEEEE')
  assert.equal(result[0].strokeInk,border.hex)
})

test('glyph outline pigment is independent of the fill and frame and only visible at positive width',()=>{
  const l={...title,textOutlineWidth:5,textOutlineInk:'#B91249',frameWidth:2,frameInk:'#123456'}
  const items=samples([l])
  const swatches=selectionPaints(items,false)
  const outline=swatches.find(s=>s.targets[0].field==='textOutlineInk')
  assert.equal(outline.hex,'#B91249')
  const [edited]=replaceGroupPaint([l],items,outline,'#D20ADB')
  assert.equal(edited.textOutlineInk,'#D20ADB')
  assert.equal(edited.frameInk,l.frameInk)
  assert.equal(edited.ink,l.ink)
  assert.equal(selectionPaints(samples([{...l,textOutlineWidth:0}]),false).some(s=>s.targets[0].field==='textOutlineInk'),false)
})
