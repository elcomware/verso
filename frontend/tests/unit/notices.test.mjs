import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {bundled} from '../../tooling/builtin.mjs'
import {browserNotices} from '../../tooling/notices.mjs'

test('Browser notices use actual emitted package modules and exact registered font text, without local source paths',()=>{
 const react=resolve('node_modules/react'),unused=resolve('node_modules/zod')
 const bundle={a:{type:'chunk',modules:{[react+'/index.js']:{},[react+'/cjs/react.production.js']:{}}},b:{type:'asset',source:'not a module'}}
 const assets=bundled()
 const text=browserNotices(bundle,assets)
 const version=JSON.parse(readFileSync(react+'/package.json','utf8')).version
 assert.ok(text.includes('react@'+version))
 assert.ok(text.includes(readFileSync(react+'/LICENSE','utf8').trim()))
 assert.equal((text.match(new RegExp('react@'+version.replaceAll('.','\\.'),'g'))||[]).length,1)
 assert.ok(text.includes(assets.get('fonts/inter-OFL.txt').toString().trim()))
 assert.ok(!text.includes(react)&&!text.includes(unused)&&!text.includes('zod@'))
 assert.match(text,/Browser bundles/)
})
