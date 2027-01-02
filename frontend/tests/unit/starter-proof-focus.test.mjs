import test from 'node:test'
import {execFileSync} from 'node:child_process'
test('all static thumbnail crop metadata matches the original authored source',()=>{
 execFileSync(process.execPath,['tools/starter-proof-focus.mjs','--check'],{stdio:'pipe'})
})
