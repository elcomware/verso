import { categoryName, type LibraryCategory } from './projectLibrary'

export function ProjectDate({kind,stamp,fr,zone,now}:{kind:LibraryCategory;stamp:string;fr:boolean;zone:string;now:number}){
  if(!stamp)return <>{categoryName(kind,fr)}</>
  const locale=fr?'fr-FR':'en-GB'
  const date=new Date(stamp)
  if(!Number.isFinite(date.getTime()))return <>{categoryName(kind,fr)}</>
  const age=Math.floor((now-date.getTime())/60000)
  const relative=new Intl.RelativeTimeFormat(locale,{numeric:'auto',style:'short'})
  const label=age<0||age>=1440?date.toLocaleDateString(locale,{timeZone:zone}) :
    age<1?relative.format(0,'second'):age<60?relative.format(-age,'minute'):relative.format(-Math.floor(age/60),'hour')
  return <>{categoryName(kind,fr)}{stamp&&<time dateTime={stamp} title={date.toLocaleString(locale,{timeZone:zone})}> · {label}</time>}</>
}
