import { invalidManualPostLink,supportsManualPostLink } from './manualPostLink'
export function ManualLinkField({channel,value,change,fr,disabled}:{channel:string;value:string;change:(v:string)=>void;fr:boolean;disabled:boolean}){
  if(!supportsManualPostLink(channel))return null
  const invalid=invalidManualPostLink(channel,value)
  return <label className="manual-link-field">
    {fr?'Lien de la publication (facultatif)':'Post link (optional)'}
    <input type="url" inputMode="url" maxLength={256} value={value} disabled={disabled} aria-invalid={invalid}
      aria-label={fr?'Lien de la publication (facultatif)':'Post link (optional)'} placeholder="https://…" onChange={e=>change(e.currentTarget.value)}/>
    <small>{fr?'Lien direct HTTPS, sans paramètres ni suivi. Fourni par vous, non vérifié par le réseau.':
      'Direct HTTPS post link, without query or tracking parameters. Supplied by you, not verified by the network.'}</small>
    {invalid&&<small role="alert">{fr?'Saisissez un lien direct vers une publication du réseau sélectionné.':'Enter a direct post link on the selected network.'}</small>}
  </label>
}
