import {useEffect} from 'react'
import {usePolicy} from '../../app/Policy'
import {browserDrafts,localNamespace,native} from '../../adapters/platform'
import {profileKeys} from '../../adapters/profileKeys'
import type {Status} from '../plans/Billing'
import {offlinePinEvent,prepareOfflinePins} from './offlinePins'

export function OfflinePinTimer({workspace,status,ready}:{workspace:string;status:Status;ready:boolean}){
  const rights=usePolicy()
  const allowed=ready&&!native&&!browserDrafts&&workspace===profileKeys.device&&!status.accountEnabled&&!status.configured&&!status.matrix&&!status.signedIn&&
    rights.can('projects.read')&&rights.can('projects.write')&&rights.can('assets.read')
  useEffect(()=>{
    if(!allowed)return
    let live=true,busy=false
    const check=()=>{if(!live||workspace!==localNamespace())throw Error('Guest scope changed')}
    const run=async()=>{
      if(busy||!live)return
      busy=true
      try{await prepareOfflinePins(workspace,check)}catch{/* No implicit transfer or destructive retry. */}finally{busy=false}
    }
    const timer=window.setInterval(run,60000)
    for(const name of ['online','studio:saved','storage',offlinePinEvent])window.addEventListener(name,run)
    document.addEventListener('visibilitychange',run)
    void run()
    return ()=>{
      live=false;clearInterval(timer)
      for(const name of ['online','studio:saved','storage',offlinePinEvent])window.removeEventListener(name,run)
      document.removeEventListener('visibilitychange',run)
    }
  },[allowed,workspace,rights.plan,rights.signedIn,JSON.stringify(rights.matrix),JSON.stringify(rights.licences)])
  return null
}
