import test from 'node:test'
import assert from 'node:assert/strict'
import {textFrameOverflow,fitFontSize} from '../../src/features/typography/textFrameFit.ts'
const item=(id,y,h,props={})=>({l:{id,kind:'text',w:.7,h:.15,...props},raw:'Text',x:100,y,w:700,h,nominal:104,tracking:-4})
test('warn only when authored fixed text frame really overflows into another visible text item or page edge',()=>{
 const title=item('title',200,310),body=item('body',450,100)
 const scene={w:1080,h:1350,items:[title,body]}
 assert.equal(textFrameOverflow(title,scene),202.5)
 assert.equal(textFrameOverflow({...title,h:200},scene),undefined)
 assert.equal(textFrameOverflow({...title,l:{...title.l,w:undefined}},scene),undefined)
 assert.equal(textFrameOverflow(title,{...scene,items:[title,{...body,l:{...body.l,hidden:true}}]}),undefined)
 const edge={...title,y:1100}
 assert.equal(textFrameOverflow(edge,{...scene,items:[edge]}),202.5)
 const close=item('body',370,100)
 assert.equal(textFrameOverflow(title,{...scene,items:[title,close]}),162)
})
test('fit finds the largest fitting size, preserves existing smaller size and reports impossibility',()=>{
 const measure=size=>size*3
 assert.equal(fitFontSize(104,202,measure),67)
 assert.equal(fitFontSize(50,202,measure),undefined)
 assert.equal(fitFontSize(104,20,measure),undefined)
 assert.equal(fitFontSize(104,202,()=>Infinity),undefined)
})
