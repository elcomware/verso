import {execFileSync} from 'node:child_process'
import {lstatSync,readdirSync,readFileSync,realpathSync,writeFileSync,renameSync} from 'node:fs'
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const noticeName=/^(?:licen[cs]e|copying|notice|patents)(?:[._-][\w.-]+)?$/i
const primaryName=/^(?:licen[cs]e|copying)(?:[._-][\w.-]+)?$/i
const maxFile=512*1024,maxBundle=2*1024*1024
const rule='\n------------------------------------------------------------\n'
function beneath(base,target){
 const rel=relative(base,target)
 if(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel))throw Error('Notice package path is outside its root')
 return rel.split(sep).join('/')
}
function ancestors(root,dir){
 const out=[]
 for(let at=realpathSync(dir);;at=dirname(at)){
  beneath(root,at);out.push(at)
  if(at===root)return out
 }
}
function filesAt(root,dirs){
 const records=new Map()
 for(const dir of [...new Set(dirs)].sort()){
  for(const name of readdirSync(dir).filter(n=>noticeName.test(n)).sort()){
   const path=join(dir,name),stat=lstatSync(path)
   if(!stat.isFile()||stat.size>maxFile)throw Error('Invalid or oversized third-party notice')
   const rel=beneath(root,path)
   const raw=readFileSync(path)
   const text=new TextDecoder('utf-8',{fatal:true}).decode(raw)
   if(!text.trim()||text.includes('\0'))throw Error('Invalid third-party notice text')
   records.set(rel,text)
  }
 }
 return records
}
function render(records){return [...records].sort(([a],[b])=>a.localeCompare(b)).map(([name,text])=>name+'\n'+text).join('\n\n')}

export function collectHostNotices(packages,env,tags=""){
 const goRoot=realpathSync(env.GOROOT),standardDirs=new Set([goRoot])
 const modules=new Map()
 for(const pkg of packages){
  if(pkg.Goroot&&pkg.Dir){for(const dir of ancestors(goRoot,pkg.Dir)) standardDirs.add(dir)}
  const m=pkg.Module
  if(!m||m.Main)continue
  if(m.Replace)throw Error('Unreviewed module replacement: '+m.Path)
  if(!m.Path||!m.Version||!m.Sum?.startsWith('h1:')||!m.Dir)throw Error('Unverified module checksum or source')
  const root=realpathSync(m.Dir)
  let entry=modules.get(m.Path)
  if(!entry){
   entry={identity:{path:m.Path,version:m.Version,sum:m.Sum},root,dirs:new Set([root])}
   modules.set(m.Path,entry)
  }else if(entry.identity.sum!==m.Sum||entry.identity.version!==m.Version||entry.root!==root)throw Error('Conflicting module identity')
  for(const dir of ancestors(root,pkg.Dir))entry.dirs.add(dir)
 }
 const standard=filesAt(goRoot,standardDirs)
 if(![...standard.keys()].some(name=>primaryName.test(name)))throw Error('Missing Go standard library notice')
 const ordered=[...modules].sort(([a],[b])=>a.localeCompare(b))
 const text=[
  'Verso — linked Go notices',
  'Scope: linked Go modules and Go toolchain/package notice files for this build. Operating-system libraries, platform runtimes, separate voice packs, media and other resources are excluded.',
  env.GOVERSION+' · '+env.GOOS+'/'+env.GOARCH,
  'GO TOOLCHAIN',render(standard),
  'LINKED GO MODULES ('+ordered.length+')',
 ]
 for(const [name,entry] of ordered){
  const records=filesAt(entry.root,entry.dirs)
  if(![...records.keys()].some(file=>primaryName.test(file)))throw Error('Missing root license notice for '+name)
  text.push(name+'@'+entry.identity.version+'\n'+render(records))
 }
 const result={goVersion:env.GOVERSION,os:env.GOOS,arch:env.GOARCH,cgo:env.CGO_ENABLED,tags,modules:ordered.map(([,m])=>m.identity),text:text.join(rule)+'\n'}
 if(Buffer.byteLength(JSON.stringify(result))>maxBundle)throw Error('Host notices exceed bundle limit')
 return result
}

function generate(tags,output){
 const go=(args)=>execFileSync('go',args,{encoding:'utf8',maxBuffer:64*1024*1024})
 const env=JSON.parse(go(['env','-json','GOROOT','GOVERSION','GOOS','GOARCH','CGO_ENABLED']))
 const packages=go(['list','-deps','-tags',tags,'-json','.']).trim().split(/\n(?=\{)/).map(line=>JSON.parse(line))
 const notices=collectHostNotices(packages,env,tags)
 const file=resolve(output),temp=file+'.tmp'
 writeFileSync(temp,JSON.stringify(notices),{mode:0o644});renameSync(temp,file)
 console.log('Linked Go notices: '+notices.modules.length+' modules for '+env.GOOS+'/'+env.GOARCH)
}
export function verifyHostNotices(notice,binary){
 const settings=new Map((binary.Settings||[]).map(({Key,Value})=>[Key,Value]))
 const expected=new Map()
 const mismatch=()=>{throw Error('Linked Go notice inventory does not match the built executable')}
 if(notice.goVersion!==binary.GoVersion||notice.os!==settings.get('GOOS')||notice.arch!==settings.get('GOARCH')||
    notice.cgo!==settings.get('CGO_ENABLED')||notice.tags!==(settings.get('-tags')||''))mismatch()
 for(const dep of binary.Deps||[]){
  if(dep.Replace||expected.has(dep.Path))mismatch()
  expected.set(dep.Path,dep)
 }
 if(notice.modules.length!==expected.size)mismatch()
 for(const m of notice.modules){
  const dep=expected.get(m.path)
  if(!dep||dep.Version!==m.version||dep.Sum!==m.sum)mismatch()
  expected.delete(m.path)
 }
 if(expected.size)mismatch()
}
function verifyExecutable(file,binary){
 const notice=JSON.parse(readFileSync(file,'utf8'))
 const build=JSON.parse(execFileSync('go',['version','-m','-json',binary],{encoding:'utf8',maxBuffer:2*1024*1024}))
 verifyHostNotices(notice,build)
 console.log('Verified embedded linked Go notice inventory against executable: '+notice.modules.length+' modules')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]==='--verify'&&process.argv.length===5)verifyExecutable(process.argv[3],process.argv[4])
 else if(process.argv.length===4)generate(process.argv[2],process.argv[3])
 else throw Error('Usage: node packaging/build/host-notices.mjs <build-tags> <output> | --verify <notice> <binary>')
}
