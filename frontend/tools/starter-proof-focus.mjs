// Generate compact crop metadata from authored starter layers, not the preview
// image or a guessed position. Editable masters remain lazy in the client.
import {readdir,readFile,writeFile} from 'node:fs/promises'
import {resolve,dirname,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {browseFocus} from '../src/features/rendering/browseFocus.ts'
const front=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const starters=resolve(front,'../assets/builtin/starters')
const feature=resolve(front,'src/features/creative')
const proofs=new Set((await readdir(resolve(feature,'posterProofs'))).filter(n=>n.endsWith('.webp')).map(n=>basename(n,'.webp')))
const entries={}
for(const group of await readdir(starters,{withFileTypes:true})){
 if(!group.isDirectory())continue
 for(const item of await readdir(resolve(starters,group.name),{withFileTypes:true})){
  if(!item.isDirectory())continue
  const folder=resolve(starters,group.name,item.name)
  const m=JSON.parse(await readFile(resolve(folder,'manifest.json'),'utf8'))
  for(const locale of ['en','fr']){
   const key=m.id+'-'+locale
   if(!proofs.has(key))continue
   const doc=JSON.parse(await readFile(resolve(folder,m.documents[locale]),'utf8'))
   assert.ok(doc.pages[m.preview],key+' lacks its authored preview page')
   entries[key]=browseFocus(doc.pages[m.preview],doc.format,locale)
  }
 }
}
assert.deepEqual(Object.keys(entries).sort(),[...proofs].sort(),'Every static proof must have an authoritative source')
const sorted=Object.fromEntries(Object.entries(entries).sort(([a],[b])=>a.localeCompare(b)))
const expected=JSON.stringify(sorted,null,2)+'\n'
const file=resolve(feature,'posterProofFocus.json')
if(process.argv.includes('--check'))assert.equal(await readFile(file,'utf8'),expected,'Regenerate starter proof crop metadata from changed source')
else await writeFile(file,expected)
console.log(Object.keys(sorted).length+' authored proof crops verified')
