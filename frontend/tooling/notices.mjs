import {lstatSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'

const sep='\n------------------------------------------------------------\n'
const noticeName=/^(?:licen[cs]e|copying|notice)(?:[._-][\w.-]+)?$/i
// Rollup modules identify actual emitted frontend packages, not every npm
// dependency or every possible Go/native host. Never emit machine paths.
export function browserNotices(bundle,resources) {
 const roots=new Set()
 for(const item of Object.values(bundle)){
  if(item.type!=='chunk')continue
  for(const raw of Object.keys(item.modules)){
   const id=raw.replaceAll('\\','/'),start=id.lastIndexOf('/node_modules/')
   if(start<0)continue
   const rest=id.slice(start+'/node_modules/'.length),parts=rest.split('/')
   const name=parts[0]?.startsWith('@')?parts.slice(0,2).join('/'):parts[0]
   if(!name||!/^(@[\w.-]+\/)?[\w.-]+$/.test(name)||name.startsWith('.'))continue
   roots.add(id.slice(0,start+'/node_modules/'.length)+name)
  }
 }
 const packages=new Map()
 for(const root of roots){
  let pkg
  try{pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'))}catch{continue}
  if(typeof pkg.name!=='string'||typeof pkg.version!=='string')continue
  const label=pkg.name+'@'+pkg.version
  if(packages.has(label))continue
  const declared=typeof pkg.license==='string'?pkg.license:'Not declared in package metadata'
  const notices=[]
  for(const file of readdirSync(root).filter(n=>noticeName.test(n)).sort()){
   const path=join(root,file),stat=lstatSync(path)
   if(!stat.isFile()||stat.size>512*1024)continue
   notices.push(file+'\n'+readFileSync(path,'utf8').trim())
  }
  packages.set(label,label+'\nDeclared licence: '+declared+'\n'+(notices.join('\n\n')||'No standalone notice file was found in this installed package.'))
 }
 const fontNotices=[...resources].filter(([name])=>/^fonts\/[\w-]+\.txt$/.test(name))
  .sort(([a],[b])=>a.localeCompare(b)).map(([name,bytes])=>name.slice('fonts/'.length)+'\n'+bytes.toString('utf8').trim())
 return [
  'Verso — third-party notices',
  'Scope: Browser bundles and registered bundled font files in this build. Native Go/OS/runtime dependencies and separately installed packs, voices or imported media are not included.',
  'BROWSER PACKAGES ('+packages.size+')',
  ...[...packages].sort(([a],[b])=>a.localeCompare(b)).map(([,text])=>text),
  'BUNDLED FONT NOTICES ('+fontNotices.length+')',
  ...fontNotices,
 ].join(sep)+'\n'
}
