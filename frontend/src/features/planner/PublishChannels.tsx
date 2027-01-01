import { Check } from 'lucide-react'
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
  const networks=destinations.filter(c=>!c.network)
  const priority=[...networks.filter(c=>selection.includes(c.id)),...networks.filter(c=>!selection.includes(c.id)&&c.connected)]
  const other=networks.filter(c=>!priority.includes(c))
  const ordered=[...priority,...other]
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
