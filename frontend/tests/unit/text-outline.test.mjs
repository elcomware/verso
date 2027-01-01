import test from 'node:test'
import assert from 'node:assert/strict'
import { validLayers } from '../../src/features/layers/layers.ts'
import { blockedEditKey } from '../../src/features/layers/access.ts'
import { paintGlyphOutline, outlineStroke, outlineCSS } from '../../src/features/typography/textOutline.ts'

const layer={id:'test',kind:'text',en:'Élan',ink:'#FFFFFF'}
test('outline is a separate finite text-only property, never a frame border',()=>{
  for (const width of [undefined,0,.25,8,30])
    assert.equal(validLayers({layers:[{...layer,textOutlineWidth:width,textOutlineInk:'#B91249'}]}),true)
  for (const width of [-1,31,NaN,Infinity,null,'5'])
    assert.equal(validLayers({layers:[{...layer,textOutlineWidth:width}]}),false)
  assert.equal(validLayers({layers:[{...layer,kind:'box',textOutlineWidth:0}]}),false)
  assert.equal(validLayers({layers:[{...layer,kind:'box',textOutlineInk:'#FFFFFF'}]}),false)
  assert.equal(validLayers({layers:[{...layer,textOutlineInk:'red'}]}),false)
  assert.equal(validLayers({layers:[{...layer,textOutlineInk:1}]}),false)
})
test('outline obeys independent plan and layer editing controls',()=>{
  const rights={enabled:key=>!key.startsWith('layer.textOutline')}
  assert.equal(blockedEditKey(layer,{...layer,textOutlineWidth:5},rights),'layer.textOutlineWidth')
  assert.equal(blockedEditKey(layer,{...layer,textOutlineInk:'#FFFFFF'},rights),'layer.textOutlineInk')
  assert.equal(blockedEditKey({...layer,textOutlineWidth:5},{...layer,textOutlineWidth:5,x:.2},rights),undefined)
})
test('legacy/zero width never strokes; positive width scales with real glyph size and paints before fill',()=>{
  const calls=[]
  const c={save(){calls.push('save')},restore(){calls.push('restore')},
    strokeText(...v){calls.push(['stroke',this.strokeStyle,this.lineWidth,this.lineJoin,...v])}}
  paintGlyphOutline(c,layer,100,'É',10,20)
  paintGlyphOutline(c,{...layer,textOutlineWidth:0,textOutlineInk:'#FFFFFF'},100,'É',10,20)
  assert.deepEqual(calls,[])
  const styled={...layer,textOutlineWidth:6,textOutlineInk:'#B91249'}
  paintGlyphOutline(c,styled,50,'É',10,20)
  assert.deepEqual(calls,['save',['stroke','#B91249',3,'round','É',10,20],'restore'])
  assert.equal(outlineStroke({textOutlineWidth:6},200),12)
  assert.deepEqual(outlineCSS(layer),{})
  assert.deepEqual(outlineCSS(styled),{WebkitTextStrokeWidth:'0.06em',WebkitTextStrokeColor:'#B91249',paintOrder:'stroke fill'})
})
