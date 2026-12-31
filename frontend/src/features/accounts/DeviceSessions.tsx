import { useRef, useState } from 'react'
import { MonitorSmartphone } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { Dialog } from '../../ui/UI'
import type { Status } from '../plans/Billing'

type Session = NonNullable<Status['sessions']>[number]
type Props = {
  status:Status
  fr:boolean
  usage:string
  toggle:()=>void
  account:()=>void
  close:()=>void
  refresh:()=>Promise<boolean>
}
type Selection = {accountId:string;target:Session|'others'}

export function DeviceSessions({status,fr,usage,toggle,account,close,refresh}:Props) {
  const [choice,ask]=useState<Selection>()
  const [warning,warn]=useState('')
  const [message,report]=useState('')
  const [pending,wait]=useState(false)
  const running=useRef(false)
  const t=(en:string,french:string)=>fr?french:en
  const sessions=status.sessions||[]
  const attached=!!status.signedIn&&!!status.accountId&&!status.error
  const others=choice?.target==='others'
  const title=choice
    ? others?t('Sign out all other devices?','Déconnecter les autres appareils ?'):t('Sign out this device?','Déconnecter cet appareil ?')
    : t('Signed-in devices','Appareils connectés')
  const cancel=()=>{
    if(running.current)return
    if(!choice)return close()
    warn('')
    ask(undefined)
  }
  function choose(target:Session|'others') {
    if(!attached||!status.accountId||running.current)return
    warn('')
    report('')
    ask({accountId:status.accountId,target})
  }
  async function remove(){
    if(!choice||running.current)return
    const {target}=choice
    if(!attached||choice.accountId!==status.accountId||
      (target!=='others'&&(!target.ref||target.current||!sessions.some(s=>!s.current&&s.ref===target.ref)))){
      warn(t('The session list changed. Cancel and refresh it.','La liste a changé. Annulez et actualisez-la.'))
      return
    }
    running.current=true
    wait(true)
    warn('')
    try{
      const response=await studioFetch(target==='others'?'/api/account/logout-others':'/api/account/logout-device',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(target==='others'?{}:{ref:target.ref}),
      })
      if(!response.ok||(await response.json()).ok!==true)throw Error()
      ask(undefined)
      const updated=await refresh()
      report(updated?t('Sign-out confirmed.','Déconnexion confirmée.'):
        t('Signed out. The list could not refresh.','Déconnexion confirmée. Actualisation impossible.'))
    }catch{
      warn(t('Could not confirm sign-out. Cancel and refresh the device list.',
        'Déconnexion non confirmée. Annulez et actualisez les appareils.'))
    }finally{
      running.current=false
      wait(false)
    }
  }
  function row(session:Session,confirm=false){
    const {current,device,ref,expiresAt}=session
    const duplicate=sessions.some(s=>s!==session&&s.device===device&&!s.current)
    const removable=ref&&/^[a-f0-9]{32}$/.test(ref)&&sessions.filter(s=>s.ref===ref).length===1
    return <div className="po-row">
      <MonitorSmartphone size={19}/>
      <span><b dir="auto">{device}</b>
        {duplicate&&!current&&removable&&<small>{t('Session ','Session ')}{ref.slice(0,6)}</small>}
        <small>{t('Expires ','Expire le ')}{new Date(expiresAt).toLocaleString(fr?'fr-FR':'en-GB')}</small>
      </span>
      {current?<em>{t('This device','Cet appareil')}</em>:!confirm&&removable&&
        <button className="sb" disabled={!attached||pending} onClick={()=>choose(session)}>{t('Sign out','Déconnecter')}</button>}
    </div>
  }
  return <Dialog key={choice?'confirm':'devices'} title={title} width={490}
    closeLabel={t('Close','Fermer')} close={cancel} onEscape={cancel}>
    <div className="plan-overview device-sessions" aria-busy={pending}>
      {choice?<>{choice.target!=='others'&&row(choice.target,true)}
        <p>{t('Signing in again will be required on the selected devices. Local projects will stay on those devices.',
          'Une nouvelle connexion sera nécessaire sur les appareils sélectionnés. Leurs projets locaux resteront en place.')}</p>
        {warning&&<p role="alert">{warning}</p>}
        <footer>
          <button className="sb" disabled={pending} onClick={cancel}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" disabled={pending||!!warning} onClick={remove}>{t('Confirm sign-out','Confirmer la déconnexion')}</button>
        </footer>
      </>:<>
        <strong>{t('Active sessions','Sessions actives')} {usage}</strong>
        {sessions.length?sessions.map((session,i)=><div key={session.ref||i}>{row(session)}</div>):
          <p>{t('The account server has not provided device details.','Le serveur de compte n’a pas fourni les détails des appareils.')}</p>}
        {message&&<p role="status">{message}</p>}
        {(status.devicesUsed||0)>1&&<button className="sb" disabled={!attached||pending} onClick={()=>choose('others')}>
          {t('Sign out all other devices','Déconnecter les autres appareils')}
        </button>}
        <footer>
          {!status.googleOnly&&<button className="sb" disabled={pending} onClick={toggle}>{t('Your plan','Votre offre')}</button>}
          {(!sessions.length||sessions.some(s=>!s.current&&!s.ref))&&
            <button className="sb" disabled={pending} onClick={account}>{t('Manage devices','Gérer les appareils')}</button>}
          <button className="sb" disabled={pending} onClick={async()=>{
            wait(true)
            report(await refresh()?t('List refreshed.','Liste actualisée.'):t('Could not refresh.','Actualisation impossible.'))
            wait(false)
          }}>{t('Refresh','Actualiser')}</button>
          <button className="sb dark" onClick={close}>{t('Done','Terminé')}</button>
        </footer>
      </>}
    </div>
  </Dialog>
}
