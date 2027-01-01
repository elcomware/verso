import { useState } from 'react'
import { CalendarClock, Download, FileImage, Maximize2, Pencil, Settings2, ShieldCheck, Trash2 } from 'lucide-react'
import type { Locale } from '../projects/model'
import { StyledCaption } from '../publishing/StyledCaption'
import { Dialog, Network } from '../../ui/UI'
import { Badge, JobImage, Post } from './AgendaPreview'
import { type Job, socialNames, clock, dateOf, localZone } from './agendaModel'
import { agendaMessages } from './agendaMessages'
import type { SocialNetwork } from './ConnectedAccounts'
import { PlannerReview } from './PlannerReview'
import { DeliveryEvidence, deliveryEvidenceTitle } from './DeliveryEvidence'
import { ManualLinkField } from './ManualLinkField'
import { invalidManualPostLink,manualPostLink } from './manualPostLink'
import './deliveryEvidence.css'
import { DeliveryApproval } from './DeliveryApproval'
import { expandSchedule, initialRule, wallInZone } from './socialSchedule'
import { retryTime, suggestedTime } from './plannerReceipt'
import { issue, zones } from './ScheduleTools'

export type ReleaseView = 'preview' | 'actions' | 'time' | 'confirm' | 'cancel'
export type ChangeTime = {time:string;zone:string;approved:boolean;fold:typeof initialRule.fold}
type Action = 'time'|'cancel'|'confirm'|'caption'|'image'
type Props = {
  active:Job; lang:Locale; workspace:string; zone:string; channels:SocialNetwork[]
  proposal?:string; dialog:ReleaseView; busy:boolean; notice:string
  publish:boolean; scheduling:boolean; allowAutomatic:boolean; moveable:boolean; cancellable:boolean
  setDialog:(view:ReleaseView|'')=>void
  detailed:boolean; restart?:()=>void; reconnect?:()=>void
  edit?:()=>void; refresh:(matched?:boolean)=>void
  act:(action:Action,change?:ChangeTime,link?:string)=>void
}
export function ReleaseDialog({active,lang,workspace,zone,channels,proposal,dialog,busy,notice,publish,scheduling,
  allowAutomatic,moveable,cancellable,setDialog,detailed,restart,reconnect,edit,refresh,act}:Props) {
  const fr=lang==='fr'
  const messages=agendaMessages(lang)
  const {t,longDay}=messages
  const txt=(en:string,french:string)=>fr?french:en
  const titles={
    actions:active.status==='awaiting'&&active.approval?txt('Review before posting','Vérifier avant la publication'):scheduling?txt('Manage post','Gérer la publication'):t('details'),
    preview:t('postPreview'),
    time:txt('Reschedule post','Replanifier la publication'),
    cancel:txt('Cancel this release?','Annuler cet envoi ?'),
    confirm:txt('Mark as posted?','Marquer comme publiée ?'),
  }
  const preview=dialog==='preview'&&active.status!=='held'
  const actions=dialog==='actions'
  const status=active.status
  const output=detailed&&actions&&!active.example&&!active.replacedBy
  const reviewing=output&&status==='awaiting'&&!!active.approval
  const context=output?deliveryEvidenceTitle(active,fr):undefined
  const [time,setTime]=useState(()=>proposal||wallInZone(suggestedTime(active),localZone))
  const [target,setTarget]=useState(proposal?zone:localZone)
  const [approved,approve]=useState(false)
  const [postLink,setPostLink]=useState('')
  const [fold,choose]=useState<typeof initialRule.fold>('')
  const check=dialog==='time'?expandSchedule(time,target,initialRule):undefined
  const plan=check?.error==='fold'&&fold?expandSchedule(time,target,{...initialRule,fold}):check
  const disabled=busy||(dialog==='confirm'&&invalidManualPostLink(active.channel,postLink))||!!plan&&(!!plan.error||+plan.rows[0].at<retryTime(active)||active.auto&&!approved)
  const open=edit && <button className="sb" onClick={edit} disabled={busy}>
    <Pencil size={15}/>{active.example?t('editPost'):t('openProject')}
  </button>
  const stamp=<time dateTime={active.scheduledAt}>{longDay(dateOf(active,zone))} · {clock(active,zone)} · {zone}</time>
  const previewButton=active.status!=='held'&&<button className="sb" disabled={busy} onClick={()=>setDialog('preview')}>
    <Maximize2 size={15}/>{t('preview')}
  </button>
  return <Dialog closeLabel={t('close')} title={context||titles[dialog]} width={reviewing?1440:context?424:preview?566:actions?516:492}
    close={()=>{if(!busy)setDialog('')}} onEscape={()=>{if(!busy)setDialog('')}}>
    <div className="ag-release" data-view={dialog} data-proof={context?status:reviewing?'review':undefined}>
      {reviewing&&<aside className="ag-review-source" aria-label={txt('Saved release','Envoi enregistré')}>
        <h3>{txt('Release','Envoi')}</h3>
        <div className="ag-review-project"><FileImage size={23}/><div><strong>{active.project}</strong>
          <small>{txt('Saved image · local revision','Image enregistrée · révision locale')} {active.approval?.revision}</small></div></div>
        <h4>{txt('Destination','Destination')}</h4>
        <div className="ag-review-destination"><Network id={active.channel} size={28} decorative/><div>
          <strong>{socialNames[active.channel]||active.channel}</strong>
          <small>{active.target?.name||active.account||txt('No saved profile','Aucun profil enregistré')}</small>
          {active.target?.handle&&<small>{active.target.handle}</small>}</div></div>
        <h4>{txt('Delivery','Envoi')}</h4>
        <p>{stamp}</p><Badge t={t} row={active}/>
        <p className="ag-review-notice"><ShieldCheck size={17}/>{txt('Review applies only to this saved release.','La validation concerne uniquement cet envoi enregistré.')}</p>
      </aside>}
      {reviewing&&<aside className="ag-review-preview" aria-label={txt('Saved output preview','Aperçu enregistré')}>
        <h3>{socialNames[active.channel]||active.channel} {txt('preview','· aperçu')}</h3>
        <Post t={t} fr={fr} row={active} workspace={workspace}/>
      </aside>}
      <div className={reviewing?'ag-review-details':undefined}>
      {preview?<div className="ag-large">
        <Post t={t} fr={fr} row={active} workspace={workspace}/>
        {!active.article&&!active.example&&<p className="ag-preview-output"><FileImage size={14}/>{txt('Single-image delivery','Envoi d’une image')}</p>}
        <div className="ag-bottom">{stamp}<Badge row={active} t={t}/></div>
        <footer>{open}
          <button className="sb dark" onClick={()=>setDialog('actions')}>
            <Settings2 size={16}/>{scheduling?titles.actions:t('details')}
          </button>
        </footer>
      </div>:<>
        <div className="ag-summary">
          {!context&&<div className="ag-thumb"><JobImage t={t} row={active} thumbnail/></div>}
          <div>
            <strong>{active.project}</strong>
            <small>{[socialNames[active.channel]||active.channel,active.account,active.target?.name,active.target?.handle].filter(Boolean).join(' · ')}</small>
          </div>
          <Badge t={t} row={active}/>
        </div>
        {actions?<><div className="ag-when"><CalendarClock size={16}/>{stamp}</div>
          {context&&status!=='held'&&<div className="ag-proof-image"><JobImage t={t} row={active}/></div>}
          {zone!==localZone&&<time dateTime={active.scheduledAt}>
            {t('local')} · {longDay(dateOf(active,localZone))} · {clock(active,localZone)}
          </time>}
          {active.example?<p>{t('example')}</p>:<>
            {active.styles?.length?<StyledCaption parts={active.styles} fr={fr}
              copyLabel={publish&&active.status==='manual'?t('copyFormatted'):undefined}/>:
              <p className="ag-caption">{active.caption||t('noCaption')}</p>}
            <DeliveryEvidence key={status} row={active} fr={fr} publish={publish}/>
            {restart&&<button className="sb dark ag-recover" onClick={restart}>
              <CalendarClock size={16}/>{txt('Prepare a new review','Préparer une nouvelle validation')}
            </button>}
            {reconnect&&<button className="sb dark ag-recover" onClick={reconnect}>
              <Settings2 size={16}/>{txt('Review connection','Vérifier la connexion')}
            </button>}
            {publish&&<PlannerReview lang={lang} item={active} channels={channels} onRefresh={refresh}/>}
            {active.approval&&<DeliveryApproval requestChanges key={active.approval.fingerprint} item={active} fr={fr} refresh={()=>refresh()}/>}
            {active.replacedBy&&<p>{t('moved')}</p>}
            {scheduling&&active.auto&&!active.approval&&!moveable&&!active.replacedBy&&
              ['queued','failed'].includes(active.status)&&<p>{t(allowAutomatic?'reconnect':'upgrade')}</p>}
            {edit&&!active.approval&&<small>{t('unchanged')}</small>}
          </>}
          <div className="ag-release-menu">
            {previewButton}
            {open}
            {moveable&&<button className="sb" disabled={busy} onClick={()=>setDialog('time')}>
              <CalendarClock size={16}/>{t('reschedule')}
            </button>}
            {publish&&!active.example&&!['cancelled','sending','unknown','held','awaiting'].includes(active.status)&&<>
              <button className="sb" disabled={busy} onClick={()=>act('image')}>
                <Download size={15}/>{txt('Download image','Télécharger l’image')}
              </button>
              <button className="sb" disabled={busy} onClick={()=>act('caption')}>
                <Download size={15}/>{txt('Download caption','Télécharger la légende')}
              </button>
            </>}
            {publish&&!active.example&&active.status==='manual'&&(
              <button className="sb ag-record" disabled={busy} onClick={()=>setDialog('confirm')}>{t('markPosted')}</button>
            )}
          </div>
          <footer>
            {cancellable&&<button className="sb ag-cancel" disabled={busy} onClick={()=>setDialog('cancel')}>
              <Trash2 size={15}/>{t('cancelDelivery')}
            </button>}
            <button className="sb dark" disabled={busy} onClick={()=>setDialog(context||reviewing||active.status==='held'?'':'preview')}>{txt('Done','Terminé')}</button>
          </footer>
        </>:!active.example&&dialog!=='preview'&&<>
          {dialog==='time'?<div className="ag-change">
            {retryTime(active)>Date.now()&&<p>{messages.cooldown(active.retryAt!)}</p>}
            <div className="ag-change-zone">{t('newDate')} {target}</div>
            <div className="ag-change-duo">
              <label>{txt('Date','Date')}
                <input type="date" disabled={busy} value={time.split('T')[0]??''}
                  onChange={e=>{setTime(e.target.value+'T'+(time.split('T')[1]??''));choose('');approve(false)}}/>
              </label>
              <label>{txt('Time','Heure')}
                <input type="time" disabled={busy} value={time.split('T')[1]??''}
                  onChange={e=>{setTime((time.split('T')[0]??'')+'T'+e.target.value);choose('');approve(false)}}/>
              </label>
            </div>
            <label>{txt('Time zone','Fuseau horaire')}
              <select aria-label={txt('Time zone','Fuseau horaire')} value={target} disabled={busy} onChange={e=>{setTarget(e.target.value);choose('');approve(false)}}>
                {zones.map(z=><option key={z}>{z}</option>)}
              </select>
            </label>
            {check?.error==='fold'&&<label>
              {txt('Clock change','Changement d’heure')}
              <select value={fold} onChange={e=>{choose(e.target.value as typeof fold);approve(false)}}>
                <option value="">{txt('Select occurrence','Choisir une occurrence')}</option>
                <option value="earlier">{txt('First occurrence','Première occurrence')}</option>
                <option value="later">{txt('Second occurrence','Deuxième occurrence')}</option>
              </select>
            </label>}
            {plan?.error&&<p role="alert">{issue(plan,fr)}</p>}
            {active.auto&&<label>
              <input type="checkbox" disabled={busy} checked={approved} onChange={e=>approve(e.target.checked)}/>{' '}
              {messages.approve(active.account)}
            </label>}
          </div>:<>
            <p>{t(dialog==='cancel'?'cancelQuestion':'confirmQuestion')}</p>
            {dialog==='confirm'&&<ManualLinkField channel={active.channel} value={postLink} change={setPostLink} fr={fr} disabled={busy}/>}
          </>}
          <footer>
            <button disabled={busy} className="sb" onClick={()=>setDialog('actions')}>
              {dialog==='cancel'?txt('Keep scheduled','Maintenir la publication'):txt('Cancel','Annuler')}
            </button>
            <button disabled={disabled} className={'sb dark'+(dialog==='cancel'?' ag-destructive':'')}
              onClick={()=>act(dialog,{time,zone:target,approved,fold},dialog==='confirm'?manualPostLink(active.channel,postLink):undefined)}>
              {t(dialog==='time'?'saveTime':dialog==='cancel'?'confirmCancel':'posted')}
            </button>
          </footer>
        </>}
      </>}
      {notice&&<p role="status">{notice}</p>}
      </div>
    </div>
  </Dialog>
}
