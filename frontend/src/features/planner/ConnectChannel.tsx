import { useEffect, useRef, useState } from 'react'
import { ChevronRight, ExternalLink, KeyRound, ShieldCheck, UsersRound } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { native } from '../../adapters/platform'
import { Dialog, Network } from '../../ui/UI'
import { accountList, ConnectedAccounts, type SocialNetwork } from './ConnectedAccounts'
import { channelScopes, freshConnection, portalFor, requestAuthorization } from './channelAuthorization'
import './channelCenter.css'

type Props={
  fr:boolean; workspace:string; channels:SocialNetwork[]; initial?:string
  close:(channel?:string,subject?:string)=>void
}
export function ConnectChannel({fr,workspace,channels,initial,close}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const {can,enabled}=usePolicy()
  const [target,select]=useState(initial)
  const [manage,show]=useState('')
  const [selected,choose]=useState(0)
  const [problem,fail]=useState('')
  const [pending,wait]=useState(false)
  const [portal,setPortal]=useState<URL|null>()
  const cancel=useRef<()=>void>(undefined)
  const allowed=can('channels.manage')
  const current=channels.find(c=>c.id===target)
  const scopes=channelScopes(current?.id||'')
  const scope=scopes[selected]
  const host=allowed&&!!current&&!!scope&&!native&&enabled('network.'+target)&&enabled('publish.automatic','Ultimate')
  const invalidate=()=>{cancel.current?.();cancel.current=undefined}
  const dismiss=()=>{invalidate();close()}
  useEffect(()=>{
    let live=true
    setPortal(undefined)
    fail('')
    if(host&&target)portalFor(target).then(url=>{if(live)setPortal(url)})
      .catch(()=>{if(live)setPortal(null)})
    return ()=>{live=false;invalidate()}
  },[host,target,workspace])
  if(!allowed||manage)return <ConnectedAccounts fr={fr} initialChannel={manage||target} workspace={workspace} close={dismiss}/>
  const enter=(id:string)=>{
    if(!channelScopes(id).length){show(id);return}
    choose(0)
    select(id)
  }
  const available=channels.filter(c=>enabled('network.'+c.id))
  // The three approved quick providers are shown first; the real remaining
  // services and existing per-network eligibility are retained in a disclosure.
  const first=['linkedin','facebook','instagram'].flatMap(id=>available.filter(c=>c.id===id))
  const prominent=first.length?first:available.slice(0,3)
  const additional=available.filter(c=>!prominent.includes(c))
  const provider=(c:SocialNetwork)=><button key={c.id} type="button" data-channel={c.id} onClick={()=>enter(c.id)}>
    <Network id={c.id} size={30} decorative/>
    <span>{c.name}<small>{channelScopes(c.id).map(item=>item.label[Number(fr)]).join(' · ')||t('Manual profile','Profil manuel')}</small></span>
    <ChevronRight size={16}/>
  </button>
  if(!current||!scope)return <Dialog title={t('Connect a channel','Associer un réseau')} width={518} close={dismiss} closeLabel={t('Close','Fermer')}>
    <div className="cc-connect">
      <p>{t('Choose a service for ','Choisissez un service pour ')}{workspace}.</p>
      <div className="cc-choices">
        {prominent.map(provider)}
        {!!additional.length&&<details className="cc-more-providers">
          <summary>{t('More services','Autres services')} <span className="cc-provider-count">{additional.length}</span></summary>
          <div>{additional.map(provider)}</div>
        </details>}
      </div>
      <div className="cc-notice"><ShieldCheck size={17}/>{t('Never enter a social password in Verso. The host verifies automatic access.',
        'Ne saisissez jamais votre mot de passe dans Verso. Le serveur vérifie les accès automatiques.')}</div>
      <footer><button className="sb" onClick={dismiss}>{t('Cancel','Annuler')}</button></footer>
    </div>
  </Dialog>

  const descriptions:Record<string,string>={
    w_organization_social:t('Publish on behalf of the organisation','Publier au nom de l’organisation'),
    'image-owner':t('Verify the image owner','Vérifier le propriétaire de l’image'),
    w_member_social:t('Publish to the member profile','Publier sur le profil du membre'),
    pages_manage_posts:t('Publish page posts','Publier sur la page'),
    pages_read_engagement:t('Check published content','Vérifier le contenu publié'),
    pages_show_list:t('View managed pages','Voir les pages gérées'),
    'read:accounts':t('Read the profile','Lire le profil'),
    'write:media':t('Upload media','Transférer les médias'),
    'write:statuses':t('Publish updates','Publier des actualités'),
    'com.atproto.repo.uploadBlob':t('Upload media','Transférer les médias'),
    'com.atproto.repo.createRecord':t('Create posts','Créer des publications'),
  }
  const start=()=>{
    if(!host||!portal||pending)return
    wait(true);fail('')
    const failed=()=>{
      wait(false)
      fail(t('Access was not verified. Check the account and try again.',
        'Accès non vérifié. Vérifiez le compte et réessayez.'))
    }
    try{
      let live=true
      const stop=requestAuthorization(portal,current.id,scope,async subject=>{
        if(!subject){failed();return}
        try{
          const next=(await accountList()).channels.find(c=>c.id===current.id)
          if(!live)return
          if(!freshConnection(current,next,scope,subject)){failed();return}
          window.dispatchEvent(new Event('studio:queuechange'))
          close(current.id,subject)
        }catch{if(live)failed()}
      })
      cancel.current=()=>{live=false;stop()}
    }catch{failed()}
  }
  return <Dialog title={t('Authorise ','Autoriser ')+current.name} width={532} close={dismiss} closeLabel={t('Close','Fermer')}>
    <div className="cc-connect">
      <div className="cc-service"><img src="/verso.svg" alt="Verso"/><ChevronRight size={16}/><Network id={current.id} size={42} decorative/></div>
      <p>{t('Review access for ','Vérifiez l’accès pour ')}{workspace}. {t('Automatic posting requires an approved account and explicit consent for each delivery.',
        'La publication automatique exige un compte validé et votre accord pour chaque envoi.')}</p>
      <label>{t('Account type','Type de compte')}
        <select disabled={pending} value={selected} onChange={e=>{choose(Number(e.target.value));fail('')}}>
          {scopes.map((item,i)=><option key={item.kind} value={i}>{item.label[Number(fr)]}</option>)}
        </select>
      </label>
      <strong>{t('Required permissions','Autorisations requises')}</strong>
      <ul className="cc-permissions">{scope.permissions.map(p=><li key={p}><KeyRound size={16} aria-hidden="true"/>
        <span>{descriptions[p]||t('Required provider permission','Autorisation requise par le réseau')}<small>{p}</small></span>
      </li>)}</ul>
      <div className="cc-notice"><ShieldCheck size={18}/><span>{host&&portal?
        t('Continue on ','Continuez sur ')+portal.host+'. '+t('Existing reminders stay manual.','Les rappels existants restent manuels.'):
        host&&portal===undefined?t('Checking host…','Vérification du serveur…'):
        t('Browser authorisation is unavailable here. Your host manages automatic access. You can still use a manual profile.',
          'Autorisation par navigateur indisponible. Le serveur gère les accès automatiques. Vous pouvez utiliser un profil manuel.')}</span></div>
      {pending&&<small role="status">{t('Waiting for approval…','En attente de validation…')}</small>}
      {problem&&<small role="alert">{problem}</small>}
      <footer>
        <button className="sb" onClick={dismiss}>{t('Cancel','Annuler')}</button>
        <button className="sb" disabled={pending} onClick={()=>show(current.id)}><UsersRound size={16}/>{t('Manual profile','Profil manuel')}</button>
        {host&&portal&&<button className="sb dark" disabled={pending} onClick={start}>
          <ExternalLink size={16}/>{t('Continue in browser','Ouvrir le navigateur')}
        </button>}
      </footer>
    </div>
  </Dialog>
}
