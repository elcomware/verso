import test from 'node:test'
import assert from 'node:assert/strict'
import {implicitBlankOutline} from '../../src/features/editor/blankOutline.ts'

const copy={label:'',title:'',body:'',footer:'',caption:'',alt:''}
const page={style:12,logo:'none',picture:'',en:{...copy},fr:{...copy}}
test('only genuinely empty implicit page slots receive the blank Design presentation',()=>{
 assert.equal(implicitBlankOutline(page),true)
 for(const patch of [
   {style:3},{logo:'full'},{picture:'data:image/jpeg;base64,example'},
   {en:{...copy,title:'An authored title'}},{fr:{...copy,footer:'Une mention'}},
   {layers:[{id:'title',kind:'text',field:'title'}]},
   {containers:[{id:'group',name:'Actual group'}]},
   {artwork:'print'},{background:{src:'example'}},
 ])assert.equal(implicitBlankOutline({...page,...patch}),false)
 // Page metadata does not itself create an authored visual layer.
 assert.equal(implicitBlankOutline({...page,fill:'#123456',en:{...copy,alt:'Page description'}}),true)
})
