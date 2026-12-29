import { useRef } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Inline, type RangePair } from '../canvas/Inline'
import type { Layer } from '../layers/layers'
import type { Format, Page } from '../projects/model'
import { canResize, editTable, writingTable, type TableEdit } from './tableCells'
import './writingTable.css'

export { makeTable, writingTable } from './tableCells'

type Props={
  setRange:(range:RangePair)=>void
  page:Page; format:Format; fr:boolean; selected:Layer
  change:(patch:Partial<Page>,remember?:boolean,session?:symbol)=>void
  select:(id:string)=>void; notify:(message:string)=>void
} & ({sheet?:false}|{
  sheet:true;range:RangePair;formatKey:(key:'bold'|'italic'|'underline')=>void
  cancel:(step:symbol)=>void;finish:()=>void
})
export function WritingTable(props:Props) {
  const {page,format,fr,selected,change,select,notify,setRange}=props
  const typing=useRef(Symbol())
  const table=writingTable(page,selected)
  if(!table)return null
  const {cells,locked,aligned}=table
  const t=(en:string,f:string)=>fr?f:en
  const lang=fr?'fr':'en'
  function apply(edit:TableEdit){
    const next=editTable(page,format,fr,selected,edit)
    if(!next)return notify(t('Check the table size and text formatting.','Vérifiez les dimensions du tableau et la mise en forme.'))
    change({layers:next.layers},true,'cell' in edit?typing.current:undefined)
    if(next.selection!==selected.id)select(next.selection)
  }
  if(props.sheet)return <div className="sv-table-sheet">
    <table aria-label={t('Table','Tableau')} style={{minWidth:cells[0].length*85}}>
      <tbody>{cells.map((line,r)=><tr key={line[0].id}>{line.map((l,c)=>{
        const Cell=r?'td':'th'
        return <Cell key={l.id} scope={r?undefined:'col'} tabIndex={-1} data-block={l.id}
          style={{backgroundColor:l.textBackground,color:l.ink}}>
          <Inline item={{l,raw:l[lang]??'',face:l.face??'Inter',ink:l.ink??'inherit',bold:l.bold??true,
              align:l.align??'left',size:l.size??30,leading:l.leading??1.2,tracking:l.tracking??0}}
            manuscript={{label:t('Table','Tableau')+' · '+(r+1)+' × '+(c+1),locked,preserveInk:!!l.textBackground,
              activate:()=>{typing.current=Symbol();select(l.id)},placeholder:r?'':t('Heading ','Titre ')+(c+1)}}
            lang={lang} range={props.range} setRange={setRange} write={value=>apply({cell:l.id,value})}
            format={props.formatKey} cancel={()=>props.cancel(typing.current)} finish={props.finish}/>
        </Cell>
      })}</tr>)}</tbody>
    </table>
  </div>
  const action=(axis:'rows'|'columns',delta:1|-1,label:string)=>{
    const edit={axis,delta}
    const Icon=delta===1?Plus:Minus
    function resize(){
      if(delta<0){
        const removed=axis==='rows'?cells.at(-1)!:cells.map(line=>line.at(-1)!)
        if(removed.some(l=>l.en||l.fr||l.motion||l.window)&&!window.confirm(
          t('Remove these cells and their translations?','Supprimer ces cellules et leurs traductions ?')))return
      }
      apply(edit)
    }
    return <button type="button" disabled={!canResize(page,table,edit)} onClick={resize}
      aria-label={(delta>0?t('Add ','Ajouter une '):t('Remove ','Supprimer la '))+label.toLocaleLowerCase()}>
      <Icon aria-hidden/>{label}
    </button>
  }
  const index=cells.flat().findIndex(l=>l.id===selected.id),cols=cells[0].length
  return <>
    <label>{t('Cell ','Cellule ')+String.fromCharCode(65+index%cols)+(1+Math.floor(index/cols))}
      <textarea maxLength={4000} rows={2} readOnly={locked} value={selected[lang]??''}
        onFocus={()=>{typing.current=Symbol()}}
        onSelect={e=>setRange([e.currentTarget.selectionStart,e.currentTarget.selectionEnd])}
        onChange={e=>apply({cell:selected.id,value:e.target.value})}/>
    </label>
    <div className="sv-table-actions">
      {action('rows',1,t('Row','Ligne'))}
      {action('columns',1,t('Column','Colonne'))}
      {action('rows',-1,t('Last row','Dernière ligne'))}
      {action('columns',-1,t('Last column','Dernière colonne'))}
    </div>
    {locked?<small>{t('Unlock the table layers to edit.','Déverrouillez les calques du tableau pour le modifier.')}</small>
      :!aligned?<small>{t('Align the cells in Design to resize this table.','Alignez les cellules dans Création pour redimensionner ce tableau.')}</small>
      :<small>{cells.length} × {cols} · {t('Each cell uses one layer.','Chaque cellule utilise un calque.')}</small>}
  </>
}
