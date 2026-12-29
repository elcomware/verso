import { useEffect, useState } from 'react'
import { UserRound } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { studioFetch } from '../../adapters/platform'
import type { Target } from '../planner/ConnectedAccounts'

// List only manually saved profiles from this workspace. Preview never checks
// a delivery checkbox, requests a public avatar or contacts the social site.
export function usePreviewIdentity(workspace:string,network:string,fr:boolean) {
  const [profiles,load]=useState<{workspace:string;rows:Target[]}>()
  const [choice,choose]=useState<Record<string,string>>({})
  const {can}=usePolicy()
  const enabled=features.planner&&can('jobs.write')
  useEffect(()=>{
    if(!enabled)return
    let request=0
    function refresh(){
      const current=++request
      studioFetch('/api/channels/profiles',{cache:'no-store'})
        .then(res=>res.ok?res.json():[])
        .then(rows=>{if(current===request&&Array.isArray(rows))load({workspace,rows})})
        .catch(()=>{if(current===request)load(undefined)})
    }
    refresh()
    window.addEventListener('studio:queuechange',refresh)
    return ()=>{request++;window.removeEventListener('studio:queuechange',refresh)}
  },[enabled,workspace])
  const contacts=enabled&&profiles?.workspace===workspace ? profiles.rows.filter(v=>v.channel===network) : []
  const key=workspace+'/'+network
  const profile=contacts.find(v=>v.id===choice[key])
  const selector=!contacts.length?null:<label className="svp-identity">
    <UserRound size={15} aria-hidden/>
    <select data-access="action.publishing.preview_profile" title={profile ? profile.name+' · '+profile.handle : undefined} value={profile?.id??''} onChange={e=>choose({...choice,[key]:e.target.value})}
      aria-label={fr?'Profil à prévisualiser':'Preview profile'}>
      <option value="">{fr?'Profil de l’espace':'Workspace profile'}</option>
      {contacts.map(p=><option key={p.id} value={p.id}>{p.handle||p.name}</option>)}
    </select>
  </label>
  return {profile,selector}
}
