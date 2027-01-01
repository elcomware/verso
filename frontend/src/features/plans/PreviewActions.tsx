import { type ReactNode, useId } from 'react'
import { LockKeyhole } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { plans, pageLimit, videoSceneLimit } from './plans'
import { availabilityLabel } from './previewAvailability'
import { pathTo } from './catalogue'
import './previewActions.css'

type Props={
  access?:string|readonly string[]
  fr?:boolean
  pages?:number
  licence?:{label:string;locked:boolean}
  className?:string
  planContext?:boolean
  children:ReactNode
}

// Keep previews outside the guarded area. The existing plan dialog handles
// both pointer and keyboard activation, including in nested modal dialogs.
export function PreviewActions({access=[],fr,pages=0,licence,className='',planContext=false,children}:Props){
  const rights=usePolicy(),id=useId()
  const keys=[...new Set(typeof access==='string'?[access]:access)].filter(Boolean)
  const denied=keys.find(key=>!rights.enabled(key))
  const required=keys.map(key=>rights.eligible(key))
  const capacity=keys.includes('video')?videoSceneLimit:pageLimit
  const eligible=plans.filter(plan=>capacity(plan,rights.base)>=pages&&required.every(tiers=>tiers.includes(plan)))
  const french=fr??rights.fr
  const licensed=keys.some(key=>pathTo(key).some(k=>Date.parse(rights.licences[k]??'')>Date.now()))
  const locked=!!denied||pages>capacity(rights.plan,rights.base)||!!licence?.locked
  const label=!denied&&licence?licence.label:licensed&&!locked?(french?'Licence active':'Licensed'):availabilityLabel(eligible,french)
  return <div className={'sv-preview-actions '+className}>
    <div className="sv-preview-start" role="group" aria-describedby={features.plans?id:undefined}
      data-access={denied??keys[0]} onClickCapture={event=>{
        const blocked=keys.find(key=>!rights.enabled(key))
        if(!blocked)return
        event.stopPropagation()
        event.preventDefault()
        rights.requireAccess(blocked)
      }}>{children}</div>
    {features.plans&&<span className="sv-preview-plan" id={id} data-locked={locked}>
      {locked&&<LockKeyhole size={14} aria-label={french?'Verrouillé':'Locked'}/>}{planContext&&!licence&&!licensed?(french?'Forfait : ':'Plan: ')+label:label}
    </span>}
  </div>
}
