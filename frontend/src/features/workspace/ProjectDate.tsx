import type { ReactNode } from 'react'
import { categoryName, type LibraryCategory } from './projectLibrary'

export function ProjectDate({kind,stamp,fr,zone,now,kindLabel}:{kind:LibraryCategory;stamp:string;fr:boolean;zone:string;now:number;kindLabel?:ReactNode}){
  const name=kindLabel??categoryName(kind,fr)
  if(!stamp)return <>{name}</>
  const locale=fr?'fr-FR':'en-GB'
  const date=new Date(stamp)
  if(!Number.isFinite(date.getTime()))return <>{name}</>
  const age=Math.floor((now-date.getTime())/60000)
  const relative=new Intl.RelativeTimeFormat(locale,{numeric:'auto',style:'short'})
  const label=age<0||age>=1440?date.toLocaleDateString(locale,{timeZone:zone}) :
    age<1?relative.format(0,'second'):age<60?relative.format(-age,'minute'):relative.format(-Math.floor(age/60),'hour')
  return <>{name}{stamp&&<time dateTime={stamp} title={date.toLocaleString(locale,{timeZone:zone})}> · {label}</time>}</>
}
