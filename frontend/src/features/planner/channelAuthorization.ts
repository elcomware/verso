import type { SocialNetwork } from './ConnectedAccounts'
import { queueRequest } from './queueRequest'

type Scope={kind:string;role:string;permissions:string[];label:[string,string]}
const supported: Record<string,Scope[]>={
  linkedin:[
    {kind:'organization',role:'administrator',permissions:['w_organization_social','image-owner'],label:['Company page','Page d’entreprise']},
    {kind:'person',role:'member',permissions:['w_member_social'],label:['Personal profile','Profil personnel']},
  ],
  facebook:[{kind:'page',role:'CREATE_CONTENT',permissions:['pages_manage_posts','pages_read_engagement','pages_show_list'],label:['Business page','Page professionnelle']}],
  bluesky:[{kind:'profile',role:'profile',permissions:['com.atproto.repo.uploadBlob','com.atproto.repo.createRecord'],label:['Profile','Profil']}],
  mastodon:[{kind:'profile',role:'profile',permissions:['read:accounts','write:media','write:statuses'],label:['Profile','Profil']}],
}
export const channelScopes=(id:string)=>Object.hasOwn(supported,id)?supported[id]:[]

export async function portalFor(id:string){
  const {portal}=await queueRequest<{portal?:string}>('/api/channels/authorization/'+encodeURIComponent(id))
  if(!portal)return null
  const url=new URL(portal)
  if(url.protocol!=='https:'||url.search||url.hash||url.username||url.password||
    url.origin===location.origin||url.href.length>1024)throw Error()
  return url
}

// The trusted portal may only ask Verso to re-read the active identities.
// No tokens, URL parameters or messages are accepted as permission to post.
export function freshConnection(previous:SocialNetwork,current:SocialNetwork|undefined,
  scope:Scope,subject:string){
  if(!current?.connected||previous.id!==current.id||!subject)return false
  const account=current.accounts?.find(row=>row.subject===subject)
  if(!account || !account.account || account.role!==scope.role ||
    !(Date.parse(account.expiresAt)>Date.now()) ||
    !scope.permissions.every(p=>account.permissions.includes(p)))return false
  const original=previous.accounts?.find(a=>a.account===account.account&&a.subject===subject)
  return !original||Date.parse(account.expiresAt)>Date.parse(original.expiresAt)
}

export function requestAuthorization(portal:URL,id:string,scope:Scope,
  complete:(subject:string|null)=>void){
  const state=crypto.randomUUID()
  const request=new URL(portal)
  request.search=new URLSearchParams({channel:id,scope:scope.kind,state,origin:location.origin}).toString()
  const popup=window.open(request.href,'_blank','popup,width=600,height=720')
  if(!popup)throw Error()
  let pending=true
  const dispose=()=>{
    pending=false
    window.removeEventListener('message',receive)
    window.clearInterval(timer)
    if(!popup.closed)popup.close()
  }
  const finish=(subject:string|null)=>{
    if(!pending)return
    dispose()
    complete(subject)
  }
  const expires=Date.now()+5*60_000
  const receive=(event:MessageEvent)=>{
    if(!pending||event.origin!==portal.origin||event.source!==popup)return
    const data=event.data
    if(!data||data.type!=='verso.channel.authorization'||data.state!==state||data.scope!==scope.kind||
      data.channel!==id)return
    finish(data.status==='approved'&&Date.now()<expires&&typeof data.subject==='string'&&data.subject.length<=512?
      data.subject:null)
  }
  const timer=window.setInterval(()=>{if(popup.closed||Date.now()>expires)finish(null)},500)
  window.addEventListener('message',receive)
  return dispose
}
