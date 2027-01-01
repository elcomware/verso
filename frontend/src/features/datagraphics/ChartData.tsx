import {useLayoutEffect,useState} from 'react'
import {Plus,Trash2,Upload,X} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'
import {palette,type Chart,validRows} from './model'
import {parseCSV} from './csv'

export function ChartData({fr,chart,close,apply,focusColour}:{fr:boolean;chart:Chart;close:()=>void;apply:(g:Chart)=>void;focusColour?:number}){
  const dialog=useModalFocus()
  useLayoutEffect(()=>{if(focusColour!==undefined)dialog.current?.querySelector<HTMLInputElement>('[data-chart-colour="'+focusColour+'"]')?.focus()},[focusColour])
  const t=(en:string,french:string)=>fr?french:en
  const [rows,set]=useState(()=>chart.rows.map(r=>({...r,value:String(r.value)})))
  const [note,source]=useState(chart.note)
  const [error,report]=useState('')
  const [busy,wait]=useState(false)
  const entries=rows.map(r=>({...r,label:r.label.trim(),value:r.value.trim()?Number(r.value):NaN}))
  const fitsAxis=chart.axisMax===undefined||entries.every(row=>!Number.isFinite(row.value)||row.value<=chart.axisMax!)
  const valid=validRows(entries)&&new TextEncoder().encode(note).length<=500&&fitsAxis
  const replace=(i:number,key:keyof typeof rows[number],value:string)=>{
    report('')
    set(rows.map((r,index)=>i===index?{...r,[key]:value}:r))
  }
  async function load(file:File){
    wait(true)
    try{
      const data=file.size<=65536&&parseCSV(await file.text())
      if(!data)throw Error()
      set(data.map(r=>({...r,value:String(r.value)})))
      report('')
    }catch{
      report(t('Use two columns (label, value), up to 12 rows and 64 KB.','Utilisez deux colonnes (libellé, valeur), 12 lignes et 64 Ko maximum.'))
    }finally{wait(false)}
  }
  const label=t('Label','Libellé'),value=t('Value','Valeur'),colour=t('Colour','Couleur')
  return <dialog ref={dialog} className="dg-data" aria-labelledby="data-heading" onCancel={close}>
    <header><h2 id="data-heading">{t('Edit chart data','Modifier les données')}</h2>
      <button type="button" onClick={close} aria-label={t('Close','Fermer')}><X/></button></header>
    <fieldset disabled={busy}>
      <div className="dg-row"><b>{label}</b><b>{value}</b><b>{colour}</b></div>
      {rows.map((row,i)=><div className="dg-row" key={i}>
        <input aria-label={label+' '+(i+1)} maxLength={80} value={row.label}
          onChange={e=>replace(i,'label',e.target.value)}/>
        <input aria-label={value+' '+(i+1)} type="number" min="0" max="1000000000" step="any"
          value={row.value} onChange={e=>replace(i,'value',e.target.value)}/>
        <input aria-label={colour+' '+(i+1)} data-chart-colour={i} type="color" value={row.colour}
          onChange={e=>replace(i,'colour',e.target.value)}/>
        <button type="button" aria-label={t('Remove row ','Supprimer la ligne ')+(i+1)} disabled={rows.length===1}
          onClick={()=>{set(rows.filter((_,j)=>i!==j));report('')}}><Trash2/></button>
      </div>)}
      <div className="dg-controls">
        <button type="button" disabled={rows.length>=12} onClick={()=>{
          report('')
          set([...rows,{label:'',value:'0',colour:palette[rows.length%palette.length]}])
        }}><Plus/>{t('Add row','Ajouter')}</button>
        <label><Upload/>{t('Import CSV','Importer CSV')}
          <input type="file" accept=".csv,text/csv" onChange={e=>{
            const file=e.target.files?.[0]
            if(file)void load(file)
            e.target.value=''
          }}/></label>
        {valid&&<output>Total &nbsp;{entries.reduce((s,r)=>s+r.value,0).toLocaleString(fr?'fr':'en')}</output>}
      </div>
      <label>{t('Source note','Source')}<input value={note} maxLength={200} onChange={e=>source(e.target.value)}/></label>
      {(error||!valid)&&<p role="alert">{error||(!fitsAxis?t('A value exceeds the fixed axis maximum. Increase it in Axes before editing these values.','Une valeur dépasse le maximum fixe de l’axe. Augmentez-le dans Axes avant de modifier ces valeurs.'):t('Check each label and value (0 to 1 billion).','Vérifiez les libellés et les valeurs (0 à 1 milliard).'))}</p>}
    </fieldset>
    <footer><button type="button" onClick={close}>{t('Cancel','Annuler')}</button>
      <button type="button" disabled={!!error||busy||!valid} onClick={()=>apply({...chart,rows:entries,note})}>
        {t('Update chart','Mettre à jour')}</button></footer>
  </dialog>
}
