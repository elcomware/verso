import { useLayoutEffect, useRef, useState } from 'react'
import { ListFilter } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import type { AgendaText } from './agendaMessages'
import { statusFilters } from './agendaModel'

export type ReleaseFilter = {
  search: string
  filter: string
  status: string
  order: string
  from: string
  until: string
}
const defaults: ReleaseFilter = {search:'',filter:'',status:'',order:'priority',from:'',until:''}

type Props = {
  t: AgendaText
  fr: boolean
  value: ReleaseFilter
  accounts: Map<string, string>
  names: Record<string, string>
  apply: (draft: ReleaseFilter) => void
}

export function ReleaseFilters({t,fr,value,accounts,names,apply}:Props) {
  const [draft,set]=useState<ReleaseFilter>()
  const trigger=useRef<HTMLButtonElement>(null)
  const form=useRef<HTMLFormElement>(null)
  const count=Object.keys(defaults).filter(k=>value[k as keyof ReleaseFilter]!==defaults[k as keyof ReleaseFilter]).length
  const close=()=>set(undefined)
  const invalid=!!draft?.from && !!draft.until && draft.until<draft.from
  const open=!!draft
  useLayoutEffect(()=>{
    if(!open)return
    const dialog=form.current?.closest('dialog')
    if(!dialog || !trigger.current)return
    const position=()=>{
      const anchor=trigger.current!.getBoundingClientRect()
      const width=dialog.offsetWidth
      const height=dialog.offsetHeight
      const compact=window.innerWidth<670
      const x=compact?(innerWidth-width)/2:Math.max(12,Math.min(innerWidth-width-12,anchor.right-width))
      const y=compact?(innerHeight-height)/2:Math.min(anchor.bottom+6,innerHeight-height-12)
      dialog.style.margin='0'
      dialog.style.inset=Math.max(8,y)+'px auto auto '+x+'px'
    }
    position()
    const observer=new ResizeObserver(position)
    observer.observe(dialog)
    window.addEventListener('resize',position)
    return ()=>{observer.disconnect();window.removeEventListener('resize',position)}
  },[open])
  return <>
    <button ref={trigger} type="button" className="sb ag-filter-toggle" aria-haspopup="dialog"
      aria-expanded={open} onClick={()=>set({...value})}>
      <ListFilter size={16}/>{fr?'Filtres':'Filters'}{count>0 && ' ('+count+')'}
    </button>
    {draft && <Dialog width={356} title={fr?'Filtrer les publications':'Filter releases'} closeLabel={t('close')} close={close}
      headerActions={<button className="ag-reset" onClick={()=>set({...defaults})}>{fr?'Réinitialiser':'Reset'}</button>}>
      <form className="ag-filter-form" ref={form} onSubmit={e=>{
        e.preventDefault()
        if(invalid)return
        apply({...draft,search:draft.search.trim()})
        close()
      }}>
        <label>{fr?'Rechercher une publication':'Find a post'}
          <input type="search" aria-label={fr?'Rechercher une publication':'Search releases'} value={draft.search} placeholder={fr?'Projet ou légende':'Project or caption'}
            onChange={e=>set({...draft,search:e.target.value})}/>
        </label>
        <label>{fr?'Réseau ou compte':'Channel or account'}
          <select aria-label={t('channel')} value={draft.filter} onChange={e=>set({...draft,filter:e.target.value})}>
            <option value="">{t('allChannels')}</option>
            {!!accounts.size && <optgroup label={t('accounts')}>
              {[...accounts].map(([id,name])=><option key={id} value={id}>{name}</option>)}
            </optgroup>}
            {Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <div>
          <label>{fr?'Statut':'Status'}
            <select aria-label={t('deliveryStatus')} value={draft.status} onChange={e=>set({...draft,status:e.target.value})}>
              <option value="">{t('allStatuses')}</option>
              {Object.entries(statusFilters).map(([id,name])=><option key={id} value={id}>{t(name)}</option>)}
            </select>
          </label>
          <label>{fr?'Trier par':'Sort by'}
            <select aria-label={fr?'Ordre des publications':'Sort releases'} value={draft.order} onChange={e=>set({...draft,order:e.target.value})}>
              <option value="priority">{fr?'À venir':'Upcoming first'}</option>
              <option value="earliest">{fr?'Date croissante':'Earliest first'}</option>
              <option value="latest">{fr?'Date décroissante':'Latest first'}</option>
            </select>
          </label>
        </div>
        <div>
          <label>{fr?'Du':'From'}<input type="date" value={draft.from} onChange={e=>set({...draft,from:e.target.value})}/></label>
          <label>{fr?'Au':'Through'}<input type="date" value={draft.until} onChange={e=>set({...draft,until:e.target.value})}/></label>
        </div>
        {invalid && <small role="alert">{fr?'Vérifiez la période.':'End date must follow start date.'}</small>}
        <footer>
          <button type="button" className="sb" onClick={close}>{fr?'Annuler':'Cancel'}</button>
          <button type="submit" className="sb dark" disabled={invalid}>{fr?'Appliquer':'Apply filters'}</button>
        </footer>
      </form>
    </Dialog>}
  </>
}
