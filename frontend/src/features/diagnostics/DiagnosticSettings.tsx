import { profileKeys } from '../../adapters/profileKeys.ts'
import { useState } from 'react'
import { localNamespace, native, studioFetch } from '../../adapters/platform'

type State = {
  available:boolean; enabled:boolean; periodDays:1|7; deliveryAvailable:boolean; destinationHost?:string
  retentionDays:number; maxBytes:number; deliveryState:'unavailable'|'off'|'scheduled'|'sending'|'sent'|'failed'
  lastAttemptAt?:string; nextAttemptAt?:string
  events:{at:string;code:string;area:string;status?:number}[]|null
}

export default function DiagnosticSettings({fr}:{fr:boolean}) {
  const [data,show] = useState<State>()
  const [busy,wait] = useState(false)
  const [error,fail] = useState(false)
  const [confirm,ask] = useState(false)
  const [share,enable] = useState(false)
  const [days,period] = useState(7)
  const t=(en:string,f:string)=>fr?f:en
  if (!native || localNamespace()!==profileKeys.device) return null
  async function load(method='GET') {
    if (busy) return
    wait(true)
    fail(false)
    ask(false)
    try {
      const response=await studioFetch('/api/diagnostics',{method,cache:'no-store',
        ...(method==='PUT' && {headers:{'Content-Type':'application/json'},
          body:JSON.stringify({enabled:share,periodDays:days,...(share&&{confirmHost:data?.destinationHost})})})})
      if(!response.ok)throw Error()
      const view:State=await response.json()
      if(!view.available) throw Error()
      show(view)
      enable(view.enabled)
      period(view.periodDays)
    } catch {
      // Discard stale history and consent controls if the device is unavailable.
      show(undefined)
      enable(false)
      fail(true)
    }
    finally {wait(false)}
  }
  const date=(value:string)=>new Date(value).toLocaleString(fr?'fr-FR':'en-GB')
  const events=data?.events??[]
  const state={
    unavailable:t('Unavailable','Indisponible'),off:t('Off','Désactivé'),scheduled:t('Scheduled','Planifié'),
    sent:t('Sent','Envoyé'),sending:t('Sending','Envoi en cours'),failed:t('Send failed','Échec de l’envoi'),
  }
  return <details className="sv-log" onToggle={e=>{if(e.currentTarget.open)void load()}}>
    <summary>{t('Device diagnostics','Diagnostic de l’appareil')}</summary>
    {error&&<p role="alert">{t('Could not update diagnostics. Try again.','Impossible de mettre à jour le diagnostic. Réessayez.')}</p>}
    {busy&&<p role="status">{t('Updating…','Mise à jour…')}</p>}
    {data&&<>
      <p>{t('This device keeps event codes, times and status numbers for up to ','Cet appareil conserve les codes, heures et statuts pendant ')}
        {data.retentionDays} {t('days','jours')} · {Math.ceil(data.maxBytes/1024)} {t('KB limit','Ko maximum')}</p>
      {events.length?<ol>{events.slice().reverse().map((e,i)=><li key={i}>
        <time dateTime={e.at}>{date(e.at)}</time>
        <span>{e.area} · {e.code}{e.status?' · '+e.status:''}</span>
      </li>)}</ol>:<p>{t('No events recorded.','Aucun événement enregistré.')}</p>}
      <p>{t('Automatic reports','Rapports automatiques')} · {state[data.deliveryState]}</p>
      {data.deliveryAvailable && data.destinationHost ? <>
        <p>{t('Share event counts only. Project content, names and individual logs stay on this device.',
          'Seuls les totaux sont transmis. Le contenu, les noms et les journaux détaillés restent sur cet appareil.')}</p>
        <label><input type="checkbox" disabled={busy} checked={share} onChange={e=>enable(e.target.checked)}/>
          <span>{t('Send counts to','Envoyer les totaux à')} <b>{data.destinationHost}</b></span>
        </label>
        {share&&<label>{t('Frequency','Fréquence')}
          <select value={days} disabled={busy} onChange={e=>period(+e.target.value)}>
            <option value="1">{t('Daily','Chaque jour')}</option><option value="7">{t('Weekly','Chaque semaine')}</option>
          </select>
        </label>}
        {data.lastAttemptAt&&<p>{t('Last attempt','Dernière tentative')} · {date(data.lastAttemptAt)}</p>}
        {data.enabled&&data.nextAttemptAt&&<p>{t('Next report','Prochain rapport')} · {date(data.nextAttemptAt)}</p>}
        {(share!==data.enabled||share&&days!==data.periodDays)&&<button className="sb dark" disabled={busy}
          onClick={()=>void load('PUT')}>{share?t('Save reporting schedule','Enregistrer la fréquence'):t('Stop reporting','Arrêter les envois')}</button>}
      </>:<p>{t('Local only. No reporting destination is configured.','Stockage local. Aucune destination configurée.')}</p>}
    </>}
    <div className="sv-log-actions">
      {confirm?<><span>{t('Permanently remove the local history?','Effacer définitivement l’historique local ?')}</span>
        <button className="sb" onClick={()=>ask(false)}>{t('Cancel','Annuler')}</button>
        <button className="sb" onClick={()=>void load('DELETE')}>{t('Confirm deletion','Confirmer la suppression')}</button></>:
        <><button className="sb" disabled={busy} onClick={()=>void load()}>{t('Refresh','Actualiser')}</button>
        {!!events.length&&<button className="sb" disabled={busy} onClick={()=>ask(true)}>{t('Clear history','Effacer l’historique')}</button>}</>}
    </div>
  </details>
}
