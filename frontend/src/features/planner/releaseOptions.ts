import { localNamespace } from '../../adapters/platform'
import type { SocialNetwork, Target } from './ConnectedAccounts'

export type Destination = SocialNetwork & { network?: string; profileID?: string }
export type ReleaseOptions = {
  channel:string
  zone:string
  time:string
  automatic:boolean
}
export type ScheduledDraft = ReleaseOptions & { reviewAgain?:boolean; fold:''|'earlier'|'later'; checkSource:()=>Promise<boolean> }

export function destinationsFor(channels:SocialNetwork[],profiles:Target[]):Destination[] {
  return channels.flatMap((net)=>[
    ...(net.accounts && net.accounts.length>1
      ? net.accounts.map(c=>({...net,id:net.id+':'+c.account,network:net.id,
          name:net.name+' · '+c.account,account:c.account}))
      : [net]),
    ...profiles.filter(p=>p.channel===net.id).map(p=>({
      id:p.id, network:net.id, profileID:p.id,
      name:net.name+' · '+p.name+' · '+p.handle, connected:false,account:'',
    })),
  ])
}

// Workspace preferences carry no handles, account credentials or posting consent.
const key=()=>localNamespace()+'.release-defaults-v1'
const valid=(v:ReleaseOptions)=>{
  if(!v || typeof v.zone!=='string' || typeof v.time!=='string'|| typeof v.channel!=='string' ||
    !/^[a-z]{0,32}$/.test(v.channel) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ||
    typeof v.automatic!=='boolean')return false
  try { new Intl.DateTimeFormat('en',{timeZone:v.zone});return true }catch{return false}
}
export function releaseOptions():ReleaseOptions|undefined {
  try {
    if(!localNamespace()||localNamespace().includes('.pending.'))return
    const value=JSON.parse(localStorage.getItem(key())||'null')
    if(valid(value))return value
  }catch{ /* Browser privacy controls can block local storage. */ }
}
export function saveReleaseOptions(value:ReleaseOptions) {
  if(!valid(value)||!localNamespace()||localNamespace().includes('.pending.'))return false
  try {
    localStorage.setItem(key(),JSON.stringify(value))
    return true
  }catch{return false}
}
