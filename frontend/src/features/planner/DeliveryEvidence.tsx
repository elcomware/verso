import { useState } from 'react'
import { ArrowUpRight, Check, Copy, Info, TriangleAlert } from 'lucide-react'
import { desktop, native, openDesktopURL } from '../../adapters/platform'
import { agendaMessages } from './agendaMessages'
import type { Job } from './agendaModel'
import { receiptLink } from './receiptLink'
import { manualPostLink } from './manualPostLink'

type Message=(en:string,fr:string)=>string

// A contextual receipt/status surface can only describe the actual saved delivery.
export function deliveryEvidenceTitle(row:Job,fr:boolean) {
  if(row.example||row.replacedBy)return undefined
  const t:Message=(en,french)=>fr?french:en
  return ({
    held:t('Post on hold','Publication suspendue'),
    manual:t('Manual post','Publication manuelle'),
    failed:t('Delivery failed','Échec de l’envoi'),
    published:t('Delivery receipt','Reçu de publication'),
    confirmed:t('Manual confirmation','Confirmation manuelle'),
  } as Partial<Record<Job['status'],string>>)[row.status]
}


const problems:Record<string,string>={
  'The selected profile was removed. Review the destination again.':'Le profil sélectionné a été supprimé. Vérifiez la destination.',
  'The delivery changed. Prepare a new version for approval.':'L’envoi a changé. Préparez une nouvelle version à approuver.',
  'The project changed. Prepare a new version for approval.':'Le projet a changé. Préparez une nouvelle version à approuver.',
  'Local review withdrawn. Prepare a new version for approval.':'La validation locale a été retirée. Préparez une nouvelle version à approuver.',
  'Delivery no longer matches the approved output.':'L’envoi ne correspond plus au contenu approuvé.',
  'Publishing access changed. Review the account and prepare a new delivery.':'L’accès à la publication a changé. Vérifiez le compte et préparez un nouvel envoi.',
  'Posting window missed. Review and schedule again.':'Heure de publication dépassée. Vérifiez et replanifiez.',
  'Stored image cannot be read.':'Impossible de lire l’image enregistrée.',
  'automatic publishing needs current account approval, permissions and media limits. Use manual handoff or review the connection':'La publication automatique exige un accès et des autorisations à jour. Vérifiez le compte ou publiez manuellement.',
  'this post exceeds the approved media limits. Adjust the post or choose manual handoff':'Les médias dépassent les limites autorisées. Corrigez-les ou choisissez l’envoi manuel.',
  'check the plan, destination, queue capacity and scheduling permissions before posting':'Vérifiez votre forfait, la destination, la capacité de la file et les autorisations de planification.',
  'confirm the configured account for automatic posting or choose manual handoff':'Confirmez le compte configuré pour l’envoi automatique ou choisissez le mode manuel.',
}

// The host returns a fixed step and optional HTTP status, never the raw
// provider response. Do not surface unexpected strings or account tokens.
function failure(error:string,t:Message){
  const result=/^([A-Za-z ]{1,48}) failed(?: \(HTTP ([1-5]\d{2})\))?\. Review the account and post requirements\.$/.exec(error)
  if(!result)return ''
  const steps:Record<string,string>={
    'Account check':'Vérification du compte',
    'Facebook Page post':'Publication sur la page Facebook',
    'Facebook Page verification':'Vérification de la page Facebook',
    'Facebook account check':'Vérification du compte Facebook',
    'Facebook photo preparation':'Préparation de la photo Facebook',
    'Image upload':'Transfert de l’image',
    'LinkedIn author or image registration':'Inscription de l’auteur ou de l’image LinkedIn',
    'LinkedIn image processing':'Traitement de l’image LinkedIn',
    'LinkedIn image upload':'Transfert de l’image LinkedIn',
    'LinkedIn post':'Publication LinkedIn',
    'Media preparation':'Préparation des médias',
    'Media processing':'Traitement des médias',
    'Post':'Publication',
    'Post preparation':'Préparation de la publication',
    'Saving delivery details':'Enregistrement des détails de l’envoi',
  }
  if(!Object.hasOwn(steps,result[1]))return ''
  return t(error,steps[result[1]]+' · Échec'+(result[2]?' (HTTP '+result[2]+')':'')+'. Vérifiez le compte et les conditions de publication.')
}

function CopyAction({t,text,label}:{t:Message;text:string;label:string}){
  const [copied,set]=useState<'ok'|'error'>()
  return <>
    <button type="button" className="sb" onClick={async()=>{
      try{await navigator.clipboard.writeText(text);set('ok')}
      catch{set('error')}
    }}>{copied==='ok'?<Check size={16}/>:<Copy size={16}/>}{label}</button>
    {copied&&<small role="status">{copied==='ok'?t('Copied','Copié'):t('Select and copy the text below.','Sélectionnez et copiez le texte ci-dessous.')}</small>}
    {copied==='error'&&<textarea readOnly value={text} aria-label={label} onFocus={e=>e.target.select()}/>}
  </>
}
export function ManualPostEvidence({channel,link,fr}:{channel:string;link?:string;fr:boolean}){
  const address=manualPostLink(channel,link)
  if(!address)return null
  const t:Message=(en,french)=>fr?french:en
  return <div className="ag-evidence manual-post-evidence">
    <small>{t('Post link supplied by you. Not verified by the network.','Lien fourni par vous. Non vérifié par le réseau.')}</small>
    {(!native||desktop)&&<a className="sb" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
      href={address} onClick={event=>{
        if(!desktop)return
        event.preventDefault()
        void openDesktopURL(address).catch(()=>window.prompt(t('Copy this address into your browser','Copiez cette adresse dans votre navigateur'),address))
      }}><ArrowUpRight size={16}/>{t('Open supplied post link','Ouvrir le lien fourni')}</a>}
    <CopyAction t={t} label={t('Copy link','Copier le lien')} text={address}/>
  </div>
}
export function DeliveryEvidence({row,fr,publish}:{row:Job;fr:boolean;publish:boolean}){
  const {t,dateTime}=agendaMessages(fr?'fr':'en')
  const text:Message=(en,french)=>fr?french:en
  if(row.status==='held'||row.status==='failed'){
    const known=row.error && Object.hasOwn(problems,row.error)
    return <div className="ag-note ag-problem"><TriangleAlert size={17}/><span>
      {known?text(row.error!,problems[row.error!]):row.status==='held'?
        text('Release paused. Check the project, account and approval before preparing a replacement.',
          'Envoi suspendu. Vérifiez le projet, le compte et la validation avant de préparer une nouvelle version.'):failure(row.error||'',text)||t('deliveryError')}
    </span></div>
  }
  if(row.status==='manual'&&publish&&!row.replacedBy&&!row.example)return <div className="ag-evidence">
    <div className="ag-note"><Info size={16}/><span>{text('Post in the social app, then record the result here. Verso will not send this post.',
      'Publiez sur le réseau, puis confirmez ici. Verso n’enverra pas cette publication.')}</span></div>
    {row.caption&&<CopyAction text={row.caption} t={text} label={text('Copy caption','Copier la légende')}/>}
  </div>
  if(row.status!=='published'&&row.status!=='confirmed')return null
  const link=receiptLink(row.status,row.channel,row.receipt)
  return <div className="ag-evidence">
    {row.status==='confirmed'?<>
      {row.confirmedAt&&<p>{t('confirmedByYou')} · {dateTime(row.confirmedAt)}</p>}
      <small>{text('Manual confirmation. The network has not verified this post.','Confirmation manuelle. Le réseau n’a pas vérifié cette publication.')}</small>
      {!row.auto&&!row.receipt&&<ManualPostEvidence channel={row.channel} link={row.manualPostLink} fr={fr}/>}
    </>:<>
      {row.receipt&&<p>{row.auto?text('Provider receipt','Reçu du réseau'):t('receipt')} · {row.receipt}</p>}
      {row.verifiedAt&&<p>{t('verified')} · {dateTime(row.verifiedAt)}</p>}
      {link?<>
        {(!native||desktop)&&<a className="sb dark" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          href={link} onClick={event=>{
            if(!desktop)return
            event.preventDefault()
            void openDesktopURL(link).catch(()=>window.prompt(text('Copy this address into your browser','Copiez cette adresse dans votre navigateur'),link))
          }}><ArrowUpRight size={16}/>{text('Open post','Ouvrir la publication')}</a>}
        <CopyAction t={text} label={text('Copy link','Copier le lien')} text={link}/>
      </>:row.receipt&&<CopyAction t={text} label={text('Copy receipt','Copier le reçu')} text={row.receipt}/>}
    </>}
  </div>
}
