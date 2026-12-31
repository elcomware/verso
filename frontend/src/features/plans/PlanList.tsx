import { useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, CircleCheck, Info, Minus, Rows3 } from 'lucide-react'
import { desktop,native,openCheckout } from '../../adapters/platform'
import { priceLink } from './checkout'
import type { Status } from './Billing'
import { AnnualButton, listed } from '../packs/PackOffers'
import { packs, canUse } from '../catalog/guidedProjects'
import { policy, usePolicy } from '../../app/Policy'
import { features as modules } from '../../app/release'
import { plans, type Plan } from './plans'
import { componentPacks } from './buildAccess'
import { PlanArt } from './PlanArt'
import './plans.css'

type Props = {
  current?: Plan
  status?: Status
  preview?: (choice: Plan) => void
  compact?: boolean
  website?: {start: () => void; prices?: Status['publicPrices']; member: boolean}
}
type Row={id:string;label:string;value:boolean|string}
const priority:Record<Plan,string[]>={
  Free:['pages','formats','books','packs'],
  Mini:['articles','wizard','sync.google','pages'],
  Max:['export.mp4','pages','sync.google','wizard'],
  Ultimate:['video.doodle','art.illustrations','art.colour','export.mp4'],
}

function publicRate(name:Plan, rates:Status['publicPrices']) {
  if (name==='Free') return 'No payment required'
  const item=rates?.[name.toLowerCase()]
  if(!item||!['USD','GBP','EUR'].includes(item.currency)||
      !Number.isSafeInteger(item.annualMinor)||item.annualMinor<=0) return 'Price coming soon'
  return new Intl.NumberFormat('en',{style:'currency',currency:item.currency,currencyDisplay:'code',
    minimumFractionDigits:item.annualMinor%100?2:0}).format(item.annualMinor/100)+' / year'
}

export function PlanList({current,status,preview,website,compact}:Props) {
  const [selected,select]=useState<Plan>()
  const [error,fail]=useState<Plan>()
  const [compare,expand]=useState(false)
  const {base:matrix,fr,annual}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const mobile=(native&&!desktop)||/^(ios|android)$/i.test(status?.device??'')
  const choices=plans.map(name=>{
    const rights=policy(name,matrix)
    const {enabled}=rights
    const formats=['png','jpg','webp','pdf','zip'].filter(k=>rights.exportable(k,1)).join(', ').toUpperCase()
    const rows:Row[]=[
      {id:'pages',label:t('Pages per design','Pages par création'),value:String(rights.pages)},
      {id:'video.scenes',label:t('Scenes per video','Scènes par vidéo'),value:enabled('video')?String(rights.videoScenes):false},
      {id:'formats',label:t('Export formats','Formats d’export'),value:formats||false},
      {id:'books',label:t('Book editor','Éditeur de livres'),value:enabled('books')},
      {id:'articles',label:t('Article editor','Éditeur d’articles'),value:enabled('articles')},
      {id:'wizard',label:t('Content wizard','Assistant de contenu'),value:enabled('wizard')},
      {id:'sync.google',label:t('Google Drive sync','Synchronisation Drive'),value:enabled('sync.google')},
      {id:'export.mp4',label:t('MP4 video export','Export vidéo MP4'),value:rights.exportable('mp4',1)},
      {id:'video.doodle',label:t('Doodle animation','Animation dessinée'),value:enabled('video.doodle')},
      {id:'art.illustrations',label:'Illustrations',value:enabled('art.illustrations')},
      {id:'art.colour',label:t('Coloured artwork','Objets en couleur'),value:enabled('art.colour')},
      {id:'packs',label:t('Industry packs','Packs sectoriels'),value:enabled('packs')&&String(packs.filter(p=>canUse(p,name,rights.matrix)).length)},
      ...Object.keys(componentPacks).map(pack=>({id:'pack.'+pack,label:pack,value:enabled('tool.graphics')&&enabled('pack.'+pack)})),
      ...(modules.planner?[{id:'publish.schedule',label:t('Scheduling','Planification'),value:enabled('publish.schedule')},
        {id:'publish.automatic',label:t('Scheduled posting','Publication programmée'),value:enabled('publish.automatic')}]:[]),
    ]
    const highlights=[...new Set([...priority[name],...rows.map(r=>r.id)])]
      .map(k=>rows.find(r=>r.id===k&&r.value)).filter((r):r is Row=>!!r).slice(0,3)
    const key=name.toLowerCase()
    const url=!website&&!preview&&status?priceLink(status,current??'Free',name,!mobile,true):undefined
    const offer=!website&&!preview&&!url&&name!==current&&name!=='Free'&&listed(key,annual?.[key])
    return {name,rows,highlights,url,offer,key}
  })
  const checkout=choices.find(c=>c.name===selected)?.url
  const live=choices.some(c=>c.url)
  const details=(name:Plan)=>{
    if(current===name)return t('You already have this plan.','Vous disposez déjà de cette offre.')
    if(name==='Free')return t('Opening these details keeps your current subscription.','Cette consultation conserve votre abonnement actuel.')
    if(status?.activated)return t('You already have a linked licence. Manage it with your provider, then refresh your plan.','Vous avez déjà une licence. Gérez-la chez votre fournisseur puis actualisez votre offre.')
    if(mobile)return t('Purchases are unavailable in this app. Sign in to use an existing plan.','Les achats sont indisponibles dans cette application. Connectez-vous pour retrouver votre offre.')
    if(status?.accountEnabled&&!status.signedIn)return t('Sign in to check your purchase options.','Connectez-vous pour voir vos options d’achat.')
    return t('Checkout is not available for this plan yet.','Le paiement pour cette offre sera disponible ultérieurement.')
  }
  return <section className="vp-plans" aria-label={t('Plan comparison','Comparer les offres')}>
    {live&&<div className="vp-note"><ArrowUpRight size={16}/>{t('Select a plan to review the price and complete payment on Freemius.','Choisissez une offre pour consulter le tarif et payer sur Freemius.')}</div>}
    <div className="vp-grid">
      {choices.map(({name,highlights,key,rows,url,offer})=>{
        const active=name===current
        if (compact) {
          return <button type="button" key={key} className="vp-summary" data-tier={key} data-active={active}
            aria-pressed={selected===name} onClick={()=>select(selected===name ? undefined : name)}>
            <strong>{name}</strong>
            <span>{active?t('Current plan','Offre actuelle'):highlights[0]?.label}</span>
            <b>{active?t('Your plan','Votre offre'):t('View features','Voir les fonctionnalités')}
              {active?<Check size={15}/>:<ArrowUpRight size={15}/>}
            </b>
          </button>
        }
        const testing=preview&&!active
        const expanded=selected===name
        const label=preview?(fr?active?'En essai · ':'Essayer ':active?'Testing ':'Preview ')+name:
          url?t('Review '+name+' pricing','Voir le tarif '+name):active?t('Your plan','Votre offre'):t(name+' details','Détails '+name)
        const show=()=>{
          fail(undefined)
          if(testing){select(undefined);preview(name);return}
          if(url){select(name);void openCheckout(url).catch(()=>fail(name));return}
          select(expanded?undefined:name)
        }
        return <article key={name} className="vp-card" data-tier={key} data-active={active}>
          <div className="vp-cover"><h3>{name}</h3><PlanArt name={name}/></div>
          {website&&<p className="vp-rate">{publicRate(name,website.prices)}</p>}
          <ul>{highlights.map(({id,label,value})=>
            <li key={id}><Check aria-hidden size={15}/>{id==='pages'||id==='video.scenes'?value+' '+label.toLowerCase():id==='formats'?value:label}</li>)}</ul>
          {website?<button type="button" className="vp-action" onClick={website.start}>
            {website.member?'Open Verso':'Start for free'}<ArrowUpRight size={16} aria-hidden/>
          </button>:offer?<AnnualButton offerKey={key}/>:<button type="button" className="vp-action" data-checkout={url?key:undefined} onClick={show}
            aria-pressed={preview?active:undefined} aria-expanded={!url&&!testing?expanded:undefined}>
            {active&&<CircleCheck size={16} aria-hidden/>}{label}
            {url?<ArrowUpRight size={17} aria-hidden/>:!active&&<ChevronRight aria-hidden size={16}/>}
          </button>}
          {expanded&&!url&&!offer&&<div className="vp-details" role="status">
            <p>{details(name)}</p>
            <small>{rows.filter(r=>r.value===true&&!highlights.includes(r)).map(r=>r.label).join(' · ')}</small>
          </div>}
        </article>
      })}
    </div>
    {compact&&selected&&<div className="vp-features" role="region" aria-label={selected}>
      <strong>{selected}</strong>
      <ul>{choices.find(c=>c.name===selected)?.rows.filter(row=>row.value!==false).map(row=>
        <li key={row.id}><Check size={14}/>{row.label}{typeof row.value==='string'?' · '+row.value:''}</li>)}</ul>
    </div>}
    {checkout&&<div className="vp-notice" role={error===selected?'alert':'status'}><Info size={16}/>
      <span>{error===selected?t('Could not open checkout.','Impossible d’ouvrir le paiement.'):
        t('Your plan updates after licence verification.','Votre offre sera actualisée après vérification de la licence.')}</span>
      {!native&&<a target="_blank" rel="noopener noreferrer" href={checkout}>{t('Open checkout','Ouvrir le paiement')} ↗</a>}
    </div>}
    <button type="button" className="vp-compare" aria-expanded={compare} onClick={()=>expand(!compare)}>
      <Rows3 size={16}/>{t('Compare features','Comparer les fonctionnalités')}<ChevronDown size={15}/>
    </button>
    {compare&&<div className="vp-comparison" role="region" aria-label={t('Feature comparison','Comparatif')} tabIndex={0}>
      <table><thead><tr><th scope="col">{t('Feature','Fonctionnalité')}</th>{plans.map(n=><th key={n} scope="col">{n}</th>)}</tr></thead>
      <tbody>{choices[0].rows.map(({id,label},i)=><tr key={id}><th scope="row">{label}</th>
        {choices.map(({name,rows})=>{
          const {value}=rows[i]
          return <td key={name}>{typeof value==='string'?value:value?<Check size={16} aria-label={t('Included','Inclus')}/>:<Minus size={14} aria-label={t('Unavailable','Indisponible')}/>}</td>
        })}</tr>)}</tbody></table>
    </div>}
  </section>
}
