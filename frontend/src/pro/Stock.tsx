import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Copy, Download, LoaderCircle, Search } from 'lucide-react'
import { desktop, studioFetch } from '../platform'
import { Dialog } from './UI'
import { stock } from './Art'
import './stock.css'

type Source = { id:string; name:string; website:string; enabled:boolean; licenses:string[] }
type Item = {
 id:string; title:string; author:string; source:string; sourceUrl:string; license:string
 licenseUrl:string; attribution:string; thumbnail:string; width:number; height:number
}
type Results = {items:Item[];page:number;more:boolean;warnings:string[]}
type Props={onPick:(url:string,attribution:string)=>void; close:()=>void}
const choices={all:'All licences',public:'Public domain / CC0',by:'CC BY',stock:'Stock licences'}
const ideas=[['valley','Landscape'],['clay','Artisan'],['chair','Design'],['facade','Architecture'],['hero','Coast'],['petal','Flowers']]
const origins=['www.artic.edu','www.flickr.com','flickr.com','commons.wikimedia.org','creativecommons.org','www.pexels.com','pixabay.com','openverse.org']

async function request<T>(path:string,init:RequestInit={}):Promise<T>{
 const res=await studioFetch('/api/media/'+path,{cache:'no-store',...init})
 if(!res.ok)throw Error((await res.json().catch(()=>null))?.error||'Could not load photos. Check your connection.')
 return res.json()
}

function Reference({href,children}:{href:string;children:ReactNode}){
 let url:URL
 try{url=new URL(href)}catch{return <span>{children}</span>}
 if(url.protocol!=='https:'||!origins.includes(url.host)||url.username||url.password)return <span>{children}</span>
 return <a href={url.href} target="_blank" rel="noopener noreferrer" onClick={e=>{
  if(!desktop)return
  e.preventDefault()
  void import('@wailsio/runtime').then(({Browser})=>Browser.OpenURL(url.href)).catch(()=>{window.prompt('Copy the source link',url.href)})
 }}>{children}<ArrowUpRight size={12}/></a>
}

export function Stock({onPick,close}:Props){
 const [sources,setSources]=useState<Source[]>([])
 const [query,setQuery]=useState('')
 const [source,setSource]=useState('all')
 const [license,setLicense]=useState('all')
 const [orientation,setOrientation]=useState('any')
 const [result,setResult]=useState<Results>()
 const [selected,setSelected]=useState<Item>()
 const [busy,setBusy]=useState<'search'|'import'|''>('')
 const [error,setError]=useState('')
 const [copied,setCopied]=useState(false)
 const [load,setLoad]=useState(0)
 const controller=useRef<AbortController|null>(null)
 const credit=useRef<HTMLTextAreaElement>(null)
 const top=useRef<HTMLDivElement>(null)
 const pexels=sources.find(s=>s.id==='pexels')?.enabled
 const pixabay=sources.find(s=>s.id==='pixabay')?.enabled
 const enabled=sources.filter(s=>s.enabled&&(source==='all'||s.id===source))
 const provider=(id:string)=>sources.find(s=>s.id===id)?.name||id
 useEffect(()=>{
  let active=true
  request<{sources:Source[]}>('sources').then(v=>{if(active)setSources(v.sources)}).catch(e=>{if(active)setError(e.message)})
  return ()=>{active=false;controller.current?.abort()}
 },[load])
 function reset(){
  setError('')
  setCopied(false)
  setSelected(undefined)
  setResult(undefined)
 }
 function dismiss(){
  controller.current?.abort()
  close()
 }
 async function find(text:string,page=1){
  const q=text.trim()
  if(!q||busy)return
  const abort=new AbortController()
  controller.current=abort
  setQuery(q)
  setError('')
  setBusy('search')
  setCopied(false)
  const params=new URLSearchParams({q,page:String(page),source,license,orientation})
  try{
   const data=await request<Results>('search?'+params.toString(),{signal:abort.signal})
   if(abort.signal.aborted)return
   setResult(data)
   setSelected(data.items[0])
   if(top.current)top.current.scrollTop=0
  }catch(e){if(!abort.signal.aborted)setError((e as Error).message)}
  finally{if(!abort.signal.aborted)setBusy('')}
 }
 async function useImage(){
  if(!selected||busy)return
  const abort=new AbortController()
  controller.current=abort
  setError('')
  setBusy('import')
  try{
   const data=await request<Item&{dataUrl:string}>('import',{method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({id:selected.id})})
   if(abort.signal.aborted)return
   if(data.id!==selected.id||!data.dataUrl.startsWith('data:image/jpeg;base64,'))throw Error('This photo could not be imported.')
   onPick(data.dataUrl,data.attribution)
   close()
  }catch(e){if(!abort.signal.aborted)setError((e as Error).message)}
  finally{if(!abort.signal.aborted)setBusy('')}
 }
 async function copy(){
  if(!selected)return
  try{await navigator.clipboard.writeText(selected.attribution);setCopied(true)}
  catch{credit.current?.focus();credit.current?.select();if(document.execCommand('copy'))setCopied(true);else setError('Select and copy the image credit below.')}
 }
 return <Dialog title="Find free images" close={dismiss} width={920}>
  <div className="stock-picker">
   <form onSubmit={e=>{e.preventDefault();void find(query)}}>
    <fieldset disabled={!!busy}>
     <div className="sk-field"><Search size={16}/><input autoFocus type="search" aria-label="Search images" placeholder="Try a topic, place or texture" value={query} maxLength={100} onChange={e=>{setQuery(e.target.value);reset()}}/></div>
     <button className="sb dark" type="submit" disabled={!query.trim()}>{busy==='search'?<><LoaderCircle size={16}/>Searching…</>:'Search'}</button>
     <div className="sk-options">
      <select aria-label="Image source" value={source} onChange={e=>{setSource(e.target.value);setLicense('all');reset()}}>
       <option value="all">All sources</option>
       {sources.map(s=><option key={s.id} value={s.id} disabled={!s.enabled}>{s.name}{s.enabled?'':' · key required'}</option>)}
      </select>
      <select aria-label="Orientation" value={orientation} onChange={e=>{setOrientation(e.target.value);reset()}}>
       <option value="any">Any orientation</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option><option value="square">Square</option>
      </select>
      <select aria-label="Licence" value={license} onChange={e=>{setLicense(e.target.value);reset()}}>
       {Object.entries(choices).filter(([id])=>id==='all'||enabled.some(s=>s.licenses?.includes(id))).map(([id,text])=><option key={id} value={id}>{text}</option>)}
      </select>
     </div>
    </fieldset>
   </form>
   <div className="sk-disclosure">Uses <Reference href="https://openverse.org/">Openverse</Reference>. No endorsement or certification by Openverse. {pexels&&<Reference href="https://www.pexels.com/">Photos by Pexels</Reference>} {pixabay&&<Reference href="https://pixabay.com/">Photos by Pixabay</Reference>}</div>
   {error&&<div role="alert" className="sk-alert">{error} {!sources.length&&<button className="sb small" onClick={()=>{setError('');setLoad(n=>n+1)}}>Retry</button>}</div>}
   {result?.warnings.length? <div className="sk-alert">{result.warnings.join(' ')}</div>:null}
   {!result?<div className="sk-start">
     <h3>Search by subject</h3>
     <div className="sk-ideas">{ideas.map(([id,name])=><button key={id} disabled={!!busy} onClick={()=>find(name)}><img src={stock[id]} alt=""/><strong>{name}</strong></button>)}</div>
     <p>Search sends your words and filters to the selected sources. Keep project details private. For offline images, use the built-in collection.</p>
    </div>:<>
    <div className="sk-body">
     {result.items.length?<div ref={top} className="sk-grid">
      {result.items.map(item=><button key={item.id} title={item.title} aria-pressed={selected?.id===item.id} disabled={!!busy} onClick={()=>{setSelected(item);setCopied(false);setError('')}}>
       <img src={item.thumbnail} alt={item.title}/><small>{item.source==='pixabay'?'Pixabay · ':''}{item.author||provider(item.source)}</small>
       {selected?.id===item.id&&<span><Check size={13}/></span>}
      </button>)}
     </div>:<p role="status">No usable matches on this page. Try another subject, a different filter or the next page when available.</p>}
     {selected&&<div className="sk-inspect">
      <img src={selected.thumbnail} alt={selected.title}/>
      <strong>{selected.title}</strong>
      <div><Reference href={selected.sourceUrl}>{selected.author?selected.author+' · ':''}{provider(selected.source)}</Reference></div>
      <div><Reference href={selected.licenseUrl}>{selected.license}</Reference> · {selected.width} × {selected.height} px</div>
      <div className="sk-copy">Photo credit <button aria-label="Copy attribution" className="iconbtn" onClick={copy}>{copied?<Check size={14}/>:<Copy size={14}/>}</button></div>
      <textarea aria-label="Photo credit" readOnly rows={2} ref={credit} value={selected.attribution}/>
      <small>{selected.source==='pixabay'?'Use in a new creative design. Do not distribute the photo alone. Check brand and model permissions.':'Verify the rights at the source. Include required credit and state any changes when posting.'}</small>
      <button className="sb dark" disabled={!!busy} onClick={useImage}><Download size={15}/>{busy==='import'?'Importing…':'Use image'}</button>
     </div>}
    </div>
    <div className="sk-pages"><button className="iconbtn" disabled={!!busy||result.page===1} aria-label="Previous results" onClick={()=>find(query,result.page-1)}><ChevronLeft size={16}/></button>
     <span aria-live="polite">Page {result.page}</span>
     <button className="iconbtn" disabled={!!busy||!result.more} aria-label="Next results" onClick={()=>find(query,result.page+1)}><ChevronRight size={16}/></button>
    </div>
   </>}
  </div>
 </Dialog>
}
