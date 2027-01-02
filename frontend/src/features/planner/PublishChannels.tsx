import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { ProviderMark } from '../../ui/ProviderMark'
import type { Destination as Channel } from './releaseOptions'
import type { Target } from './ConnectedAccounts'

type Props={
  image?:string; name:string; fr:boolean; allowAutomatic:boolean; busy:boolean; profiles:Target[]
  selection:string[]; destinations:Channel[]; channels:Channel[]; channelError:string
  toggle:(channel:Channel)=>void; accounts:(open:boolean)=>void; loadChannels:()=>Promise<void>
}

export function PublishChannels({image,name,fr,busy,selection,destinations,channels,channelError,profiles,
  toggle,accounts,loadChannels,allowAutomatic}:Props){
  const [expanded,setExpanded]=useState(false)
  const networks=destinations.filter(c=>!c.network)
  const priority=[...networks.filter(c=>selection.includes(c.id)),...networks.filter(c=>!selection.includes(c.id)&&c.connected)]
  const other=networks.filter(c=>!priority.includes(c))
  // Keep chosen and connected services permanently visible. Suggest a small
  // number of common available networks; reveal every remaining destination
  // without changing its identity, availability or delivery permissions.
  const suggestions=['linkedin','facebook','instagram','youtube','tiktok']
  const available=other.slice().sort((a,b)=>{
    const rank=(id:string)=>suggestions.includes(id)?suggestions.indexOf(id):suggestions.length
    return rank(a.id)-rank(b.id)
  })
  const limit=priority.length?2:3
  const remaining=Math.max(0,available.length-limit)
  const ordered=[...priority,...(expanded?available:available.slice(0,limit))]
  return <aside className="ep-sources">
    <h3>{fr?'Publier':'Publish'}</h3>
    <div className="ep-project">{image&&<img src={image} alt=""/>}<span><strong>{name}</strong><small>{fr?'Image de publication':'Delivery image'}</small></span></div>
    <fieldset disabled={busy}>
      <legend>{fr?'Destinations':'Channels'}</legend>
      <div className="sp-accounts">
        <span className="ep-note">
          {fr ? 'Comptes de cet espace' : 'Accounts in this workspace'}
        </span>
        <button data-access="publish.profiles" className="ep-plain" type="button" onClick={() => accounts(true)}>
          {fr ? 'Comptes associés' : 'Connected accounts'}
        </button>
      </div>
      {channelError && (
        <p className="ep-error" role="alert">
          {channelError}{' '}
          <button type="button" className="ep-plain" onClick={loadChannels}>
            {fr?'Réessayer':'Retry'}
          </button>
        </p>
      )}
      {!channels.length && !channelError && <p className="ep-note">{fr?'Chargement des réseaux…':'Loading destinations…'}</p>}
      <div className="ep-channels">
        {ordered.map((channel) => {
            const checked = selection.includes(channel.id)
            return (
              <button
                key={channel.id}
                type="button"
                aria-pressed={checked}
                data-channel-priority={checked||channel.connected?'primary':'available'}
                data-access={'network.' + (channel.network || channel.id)}
                onClick={() => toggle(channel)}
                title={channel.connected ? channel.account : fr?'Publication manuelle':'Manual handoff'}
              >
                <span className="ep-checkbox">
                  {checked && <Check size={12} strokeWidth={3} />}
                </span>
                <ProviderMark id={channel.id} decorative member={profiles.some(p => p.channel === channel.id)} />
                <span>{channel.name}{channel.connected&&<small aria-hidden="true">{channel.account}</small>}</span>
                {channel.connected && <span aria-hidden="true" className="ep-connected" />}
              </button>
            )
          })}
      </div>
      {remaining>0&&<button className="ep-more-networks" type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
        {expanded?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
        {expanded?(fr?'Moins de réseaux':'Fewer networks'):(fr?'Autres réseaux':'More networks')+' ('+remaining+')'}
      </button>}
      {destinations.some((c) => c.network) && (
        <div className="sp-targets">
          {destinations
            .filter((c) => c.network)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                data-access={'network.' + c.network}
                aria-pressed={selection.includes(c.id)}
                onClick={() => toggle(c)}
              >
                <span className="ep-checkbox">
                  {selection.includes(c.id) && <Check size={12} />}
                </span>
                <ProviderMark id={c.network || c.id} decorative member={!!c.profileID}
                  handle={profiles.find(p => p.id === c.profileID)?.handle} />
                {c.name} ·{' '}
                {c.connected ? (fr ? 'Associé' : 'Connected') : fr ? 'Manuel' : 'Manual'}
              </button>
            ))}
        </div>
      )}
      {!!channels.length && (
        <p className="ep-note">
          {!channels.some((c) => c.connected) || !allowAutomatic
            ? fr
              ? 'Publication manuelle uniquement. Terminez dans l’application du réseau.'
              : 'Manual handoff only. Finish posting in the social app.'
            : fr
              ? 'Les points verts indiquent les comptes associés. Validez chaque envoi automatique.'
              : 'Green dots mark connected accounts. Approve each automatic post.'}
        </p>
      )}
    </fieldset>
  </aside>
}
