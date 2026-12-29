import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, LockKeyhole, X } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { desktop, native, openCheckout } from '../../adapters/platform'
import { PlanDialog, type useAccess } from './Billing'
import { priceLink } from './checkout'
import { pathTo } from './catalogue'
import './planLocks.css'

type Props={item:string;close:()=>void;access:ReturnType<typeof useAccess>;save:()=>Promise<void>}
type Rights=ReturnType<typeof usePolicy>
const selector='[data-access]'

// A capture guard covers React portals, keyboard activation and non-button
// tiles. Underlying operations also check policy independently of the UI.
function install(current:()=>Rights) {
  const selected=new WeakMap<HTMLSelectElement,number>()
  const labels=new WeakMap<HTMLOptionElement,string|null>()
  function update(el:HTMLElement){
    const key=el.dataset.access,rights=current()
    const locked=!!key&&!rights.enabled(key)
    if(el instanceof HTMLOptionElement){
      const parent=el.closest('select')
      if(parent)selected.set(parent,parent.selectedIndex)
      if(locked&&!labels.has(el)){
        labels.set(el,el.getAttribute('label'))
        el.label='🔒 '+el.label
      }else if(!locked&&labels.has(el)){
        const label=labels.get(el)
        if(label==null)el.removeAttribute('label')
        else el.label=label
        labels.delete(el)
      }
    }
    if(locked){
      el.setAttribute('data-plan-locked','')
      el.setAttribute('aria-description',(rights.fr?'Verrouillé · ':'Locked · ')+rights.unlock(key))
    }else if(el.hasAttribute('data-plan-locked')){
      el.removeAttribute('data-plan-locked')
      el.removeAttribute('aria-description')
    }
  }
  function walk(node:Element){
    if(node instanceof HTMLElement&&node.hasAttribute('data-access'))update(node)
    node.querySelectorAll<HTMLElement>(selector).forEach(update)
  }
  const observer=new MutationObserver(changes=>{
    for(const m of changes){
      if(m.type==='attributes'&&m.target instanceof HTMLElement)update(m.target)
      for(const n of m.addedNodes)if(n instanceof Element)walk(n)
    }
  })
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-access']})
  function guard(e:Event){
    if(!(e.target instanceof Element))return
    const target=e.target
    if(e instanceof KeyboardEvent&&['Tab','Escape'].includes(e.key))return
    if(target instanceof HTMLSelectElement){
      if(e.type==='input'||e.type==='change'){
        const k=target.selectedOptions[0]?.dataset.access
        if(k&&!current().enabled(k)){
          e.preventDefault()
          e.stopImmediatePropagation()
          target.selectedIndex=selected.get(target)??-1
          current().requireAccess(k)
          return
        }
        selected.set(target,target.selectedIndex)
      }else selected.set(target,target.selectedIndex)
    }
    for(let node=target.closest<HTMLElement>(selector);node;node=node.parentElement?.closest<HTMLElement>(selector)??null){
      const key=node.dataset.access
      if(!key||current().enabled(key))continue
      e.stopImmediatePropagation()
      e.preventDefault()
      // Wait for the completed click so the dialog does not receive its
      // release. Disabled native controls only dispatch pointer events.
      if(!['pointerdown','mousedown','pointerup'].includes(e.type)||
        e.type==='pointerdown'&&!!target.closest(':disabled'))current().requireAccess(key)
      return
    }
  }
  const events=['click','dblclick','pointerdown','pointerup','mousedown','keydown','input','change','dragstart','drop','beforeinput']
  for(const event of events)document.addEventListener(event,guard,true)
  return {refresh:()=>walk(document.body),remove:()=>{
    observer.disconnect()
    for(const event of events)document.removeEventListener(event,guard,true)
  }}
}

export function PlanLocks({item,close,access,save}:Props){
  const rights=usePolicy()
  const live=useRef(rights)
  const binding=useRef<ReturnType<typeof install>|null>(null)
  const [compare,plans]=useState(false)
  const [error,fail]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{live.current=rights})
  useLayoutEffect(()=>{
    const installed=install(()=>live.current)
    binding.current=installed
    return installed.remove
  },[])
  useLayoutEffect(()=>{binding.current?.refresh()},[rights.plan,access.status.matrix,access.status.packs,rights.fr])
  const allowed=!!item&&rights.enabled(item)
  useLayoutEffect(()=>{
    if(allowed){close();return}
    const el=dialog.current
    if(!el)return
    fail(false)
    el.showModal()
    return ()=>el.close()
  },[item,allowed,compare])
  if(compare)return <PlanDialog access={access} close={()=>{plans(false);close()}} save={save}/>
  if(!item||allowed)return null
  const {fr,plan}=rights
  const t=(en:string,french:string)=>fr?french:en
  const tiers=rights.eligible(item)
  const parent=pathTo(item).slice(1).find(k=>!rights.enabled(k))
  const s=access.status
  const sales=features.plans&&!s.googleOnly&&tiers.length>0
  const target=sales?tiers.find(tier=>priceLink(s,plan,tier,!native||desktop,true)):undefined
  const url=target&&priceLink(s,plan,target,!native||desktop,true)
  return createPortal(<dialog className="sv-plan-lock" ref={dialog} aria-labelledby="locked-name"
    aria-describedby="locked-reason" onCancel={e=>{e.preventDefault();close()}}>
    <header><LockKeyhole size={18}/>{t('Current plan','Offre actuelle')} · {plan}
      <button aria-label={t('Close','Fermer')} type="button" onClick={close}><X size={17}/></button></header>
    <h2 id="locked-name">{rights.label(item)}</h2>
    {parent&&<small>{rights.label(parent)}</small>}
    <p id="locked-reason">{tiers.length?t('Available on ','Disponible avec ')+tiers.join(', ')+'.':
      t('This feature is unavailable for this installation.','Cette fonction est indisponible pour cette installation.')}</p>
    {error&&<p role="alert">{t('Could not open checkout.','Impossible d’ouvrir le paiement.')}</p>}
    <footer><button type="button" onClick={close}>{t('Go back','Retour')}</button>
      {sales&&<button type="button" onClick={()=>{access.explain(rights.label(item)+' · '+tiers.join(', '));plans(true)}}>
        {t('View plans','Voir les offres')}</button>}
      {url&&<button type="button" onClick={()=>void openCheckout(url).catch(()=>fail(true))}>
        {t('Upgrade to ','Passer à ')}{target} <ArrowUpRight size={15}/></button>}</footer>
  </dialog>,document.body)
}
