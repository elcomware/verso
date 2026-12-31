import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, FolderPlus, LockKeyhole, LockKeyholeOpen, Pencil, Trash2, Ungroup } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { useCanvas } from '../canvas/Canvas'
import { stack, update } from '../layers/layers'
import type { Page } from '../projects/model'
import './layerMenu.css'

export type MenuTarget={id:string;name:string;x:number;y:number;rename?:boolean}
type Props={
  a:ReturnType<typeof useCanvas>
  page:Page;change:(patch:Partial<Page>)=>void
  target:MenuTarget;close:()=>void
}
export function LayerMenu({a,page,change,target,close}:Props){
  const rights=usePolicy()
  const t=(en:string,fr:string)=>a.fr?fr:en
  const layer=a.item!.l
  const [rename,edit]=useState(target.rename)
  const [name,set]=useState(layer.name||target.name)
  const ref=useRef<HTMLDialogElement>(null)
  const locked=!!layer.locked||!rights.can('projects.write')
  useLayoutEffect(()=>{
    const node=ref.current!
    node.showModal()
    const place=()=>{
      node.style.left=Math.max(6,Math.min(target.x,innerWidth-node.offsetWidth-6))+'px'
      node.style.top=Math.max(6,Math.min(target.y,innerHeight-node.offsetHeight-6))+'px'
    }
    place()
    if(rename)node.querySelector('input')?.select()
    window.addEventListener('resize',place)
    return ()=>{node.close();window.removeEventListener('resize',place)}
  },[rename,target])
  const act=(fn:()=>void,key?:string)=>{
    if(!rights.can('projects.write')||(key&&!rights.requireAccess(key)))return
    close()
    fn()
  }
  const label=t('Rename','Renommer')
  return <dialog ref={ref} aria-label={t('Layer actions','Actions du calque')} className="layer-actions"
    onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===e.currentTarget)close()}}
    onKeyDown={e=>{
      if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();return}
      if(rename||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
      e.stopPropagation()
      e.preventDefault()
      const choices=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')]
      const at=choices.indexOf(document.activeElement as HTMLButtonElement)
      const index=e.key==='Home'?0:e.key==='End'?choices.length-1:(at+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length
      choices[index]?.focus()
    }}>
    <div>
      <strong>{target.name}</strong>
      {rename?<form onSubmit={e=>{
        e.preventDefault()
        if(name.trim()&&!locked)act(()=>change(update(page,layer,{name:name.trim()})),'layer.name')
      }}>
        <input aria-label={t('Layer name','Nom du calque')} maxLength={60} disabled={locked}
          value={name} onChange={e=>set(e.target.value)}/>
        <button type="submit" disabled={!name.trim()||locked}>{label}</button>
        <button type="button" onClick={close}>{t('Cancel','Annuler')}</button>
      </form>:<>
        <button type="button" disabled={locked} data-access="layer.name" onClick={()=>edit(true)}>
          <Pencil/>{label}<kbd>F2</kbd>
        </button>
        <button type="button" data-access="layer.duplicate" disabled={locked||stack(page).length>=64}
          onClick={()=>act(a.duplicate)}><Copy/>{t('Duplicate','Dupliquer')}</button>
        <button type="button" data-access="layer.lock" disabled={!rights.can('projects.write')}
          onClick={()=>act(()=>change(update(page,layer,{locked:!layer.locked})),'layer.lock')}>
          {layer.locked?<LockKeyholeOpen/>:<LockKeyhole/>}
          {layer.locked?t('Unlock','Déverrouiller'):t('Lock','Verrouiller')}
        </button>
        <button type="button" data-access="layer.visibility" disabled={!rights.can('projects.write')}
          onClick={()=>act(()=>change(update(page,layer,{hidden:!layer.hidden})),'layer.visibility')}>
          {layer.hidden?<Eye/>:<EyeOff/>}{layer.hidden?t('Show','Afficher'):t('Hide','Masquer')}
        </button>
        <hr/>
        <button type="button" data-access="layer.order" disabled={locked||a.z>=stack(page).length-1}
          onClick={()=>act(()=>a.reorder(1),'layer.order')}><ArrowUp/>{t('Bring forward','Avancer')}</button>
        <button type="button" data-access="layer.order" disabled={locked||a.z<1}
          onClick={()=>act(()=>a.reorder(-1),'layer.order')}><ArrowDown/>{t('Send backward','Reculer')}</button>
        <button type="button" data-access="layer.group" disabled={locked}
          onClick={()=>act(()=>a.layerTools.groupPair(layer.id),'layer.group')}><FolderPlus/>{t('Group','Grouper')}</button>
        {layer.folderId&&<button type="button" disabled={locked||a.layerTools.groupLocked(layer.folderId)}
          data-access="layer.group" onClick={()=>act(()=>a.layerTools.dissolve(layer.folderId),'layer.group')}>
          <Ungroup/>{t('Ungroup','Dissocier')}</button>}
        <hr/>
        <button type="button" disabled={locked} onClick={()=>act(a.remove)}>
          <Trash2/>{t('Delete','Supprimer')}</button>
      </>}
    </div>
  </dialog>
}
