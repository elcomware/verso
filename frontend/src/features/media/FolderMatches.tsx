import { useEffect, useRef, useState } from 'react'
import { FolderSearch } from 'lucide-react'
import { prepareImage } from './mediaFiles'
import type { Asset, Relink } from './mediaStore'

// Check locally, one file at a time. Decode only exact matches. No file names,
// directory handles or unrelated images are retained after a scan.
export function FolderMatches({files,fr,busy,change}:{
  files:Asset[];fr:boolean;busy:boolean;change:(items:Relink[],scanning:boolean)=>void
}) {
  const t=(en:string,french:string)=>fr?french:en
  const input=useRef<HTMLInputElement>(null)
  const current=useRef(0)
  const [status,show]=useState('')
  const [pending,wait]=useState(false)
  useEffect(()=>()=>{ current.current++ },[])
  async function scan(chosen:File[]) {
    const token=++current.current
    const missing=new Map(files.map(row=>[row.digest,row.id]))
    const matches:Relink[]=[]
    wait(true)
    change([],true)
    try {
      for(const [index,file] of chosen.entries()){
        if(!missing.size || matches.length>=19) break
        if(!file.size || file.size>20*1024*1024 || !/\.(png|jpe?g|webp|svg)$/i.test(file.name)) continue
        show(t('Checking','Vérification')+' · '+(index+1)+' / '+chosen.length)
        const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
        if(token!==current.current)return
        const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
        const id=missing.get(digest)
        if(!id) continue
        const values=await prepareImage(file)
        if(token!==current.current)return
        if(values.digest!==digest)throw Error()
        matches.push({id,values})
        missing.delete(digest)
      }
      show(t('Other exact matches','Autres correspondances exactes')+' · '+matches.length+
        (matches.length===19 && missing.size ? t(' · Batch full',' · Lot complet') : ''))
      change(matches,false)
    } catch {
      if(token===current.current) {
        show(t('Folder could not be checked.','Vérification du dossier impossible.'))
        change([],false)
      }
    } finally { if(token===current.current) wait(false) }
  }
  if(!files.length || !crypto.subtle) return null
  return <div className="folder-matches">
    <input type="file" hidden multiple ref={node=>{
      node?.setAttribute('webkitdirectory','')
      input.current=node
    }} aria-label={t('Search folder','Explorer un dossier')}
      onChange={e=>{const list=Array.from(e.currentTarget.files??[]);e.currentTarget.value='';if(list.length) void scan(list)}}/>
    <button className="sb" disabled={pending||busy} onClick={()=>input.current?.click()}>
      <FolderSearch size={16}/>{t('Find other missing files','Rechercher les autres fichiers manquants')}
    </button>
    <small role="status">{status || t('Only original files with an exact hash match will be offered.',
      'Seuls les originaux ayant une empreinte identique seront proposés.')}</small>
  </div>
}
