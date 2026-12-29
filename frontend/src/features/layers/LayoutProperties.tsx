import { useState } from 'react'
import { ListOrdered, LayoutGrid, AlignHorizontalSpaceBetween,
  PanelLeftOpen, PanelRightOpen, PanelTopOpen, PanelBottomOpen } from 'lucide-react'
import { GroupSection } from './GroupSections'
import { Num } from '../../ui/NumberField'
import { formatInfo, type Format, type Page } from '../projects/model'
import { compose } from '../rendering/scene'
import type { Layer } from './layers'
import { changeLayout, layoutSettings, type LayoutChange } from './gridSettings'
import './layoutProperties.css'

type Settings=NonNullable<ReturnType<typeof layoutSettings>>
type Props={
  page:Page
  format:Format
  settings:Settings
  fr:boolean
  width:number
  commit:(layers:Layer[])=>void
}
const cells=[0,.5,1] as const

function layoutEditor({page,format,settings,fr,commit}:Omit<Props,'width'>) {
  const {members,grid}=settings
  const t=(en:string,french:string)=>fr?french:en
  const error={
    capacity:t('This layout would exceed the 64-layer limit.','Cette grille dépasserait la limite de 64 calques.'),
    content:t('Keep more cells to retain your edits.','Gardez plus de cellules pour conserver vos modifications.'),
    changed:t('The group structure has changed. Edit its layers individually.','Le groupe a changé. Modifiez ses calques séparément.'),
    size:t('The content needs more space. Reduce the rows, gap or padding.','Le contenu manque de place. Réduisez les lignes, les espaces ou les marges.'),
    custom:t('Custom labels are preserved. Edit those labels individually.','Vos repères sont conservés. Modifiez-les séparément.'),
  }
  // Reserve room for the longer translation even when editing the shorter one.
  function measure(layers:Layer[]){
    const doc={...page,layers}
    const a=compose(doc,format,'en'),b=compose(doc,format,'fr')
    return a.items.map((it,i)=>Math.max(it.h,b.items[i].h)/a.h)
  }
  const cell=()=>grid?readCellAlignment(settings,measure(members),format):0
  function apply(update:LayoutChange){
    const geometry=grid&&!update.align
    const result=changeLayout(page,members[0].folderId!,format,{fr,...(geometry?{cell:cell()}:{}),...update},measure)
    if('error' in result)return error[result.error]
    commit(result.layers)
    return ''
  }
  return {cell,apply,error}
}

export function GridActions({page,format,settings,fr,commit,locked,warn}:Omit<Props,'width'>&{
  locked:boolean;warn:(message:string)=>void
}){
  const {apply}=layoutEditor({page,format,settings,fr,commit})
  return <>
    {([
      ['column-before',PanelLeftOpen,'Add column before','Ajouter une colonne avant'],
      ['column-after',PanelRightOpen,'Add column after','Ajouter une colonne après'],
      ['row-above',PanelTopOpen,'Add row above','Ajouter une ligne au-dessus'],
      ['row-below',PanelBottomOpen,'Add row below','Ajouter une ligne au-dessous'],
    ] as const).map(([insert,Icon,en,french])=>{
      const name=fr?french:en
      const limit=(insert.startsWith('column')?settings.columns:settings.rows)===3
      return <button key={insert} type="button" className="pe-btn" aria-label={name}
        title={limit?(fr?'Maximum de trois lignes ou colonnes':'Maximum of three rows or columns'):name}
        disabled={locked||limit} onClick={()=>warn(apply({insert}))}><Icon aria-hidden/></button>
    })}
    {settings.split&&<button data-access="action.layers.distribute_column_widths" type="button" className="pe-btn"
      title={fr?'Uniformiser les colonnes':'Distribute column widths'} disabled={locked||settings.firstWidth===50}
      onClick={()=>warn(apply({firstWidth:50}))}><AlignHorizontalSpaceBetween aria-hidden/></button>}
  </>
}

export function LayoutProperties(props:Props) {
  const {settings,fr,width}=props
  const t=(en:string,french:string)=>fr?french:en
  const {members,grid,columns,rows,firstWidth,align,marker,list,split,kind}=settings
  const scale=members[0].w!/.85*width/1080
  const [warning,show]=useState('')
  const editor=layoutEditor(props)
  const cell=editor.cell()
  const apply=(patch:LayoutChange)=>show(editor.apply(patch))
  const locked=members.some(l=>l.locked)
  function spacing(key:'gap'|'padding',text:string,min:number,max:number){
    return <div className="ss-layout-space">
      <small>{text}</small>
      <Num text={text} min={Math.round(min*scale)} max={Math.round(max*scale)} value={settings[key]*scale}
        caption="px" change={n=>apply({[key]:Math.max(min,Math.min(max,Math.round(n/scale)))})}/>
    </div>
  }
  return <GroupSection tab="Layout" locked={locked} title={t('Arrange contents','Répartir le contenu')}
    icon={list?ListOrdered:LayoutGrid} detail={grid?columns+' × '+rows:undefined}
    keywords="grid rows columns split alignment spacing gap padding list style grille colonnes lignes cellules répartition marge écart alignement liste">
    <div className="ss-layout-properties">
    <div className="ss-layout-fields">
      {grid&&<>
        <label>{t('Grid columns','Colonnes')}
          <select data-access="action.layers.grid_columns" value={columns} onChange={e=>apply({columns:Number(e.target.value) as 2|3})}>
            <option>2</option><option>3</option>
          </select>
        </label>
        <label>{t('Grid rows','Lignes')}
          <select data-access="action.layers.grid_rows" value={rows} onChange={e=>apply({rows:Number(e.target.value) as 1|2|3})}>
            <option>1</option><option>2</option><option>3</option>
          </select>
        </label>
      </>}
      {split&&<label>{t('Column split','Répartition')}
        <select data-access="action.layers.column_split" value={firstWidth} onChange={e=>apply({firstWidth:Number(e.target.value) as 40|50|60})}>
          {[40,50,60].map(n=><option key={n} value={n}>{n} / {100-n}</option>)}
        </select>
      </label>}
      {grid&&<label>{t('Cell alignment','Cellules')}
        <select data-access="action.layers.cell_alignment" value={cell} onChange={e=>apply({cell:Number(e.target.value) as 0|.5|1})}>
          <option value="0">{t('Start','Début')}</option>
          <option value="0.5">{t('Center','Centré')}</option>
          <option value="1">{t('End','Fin')}</option>
        </select>
      </label>}
      {list&&<label>{t('List style','Style de liste')}
        <select data-access="action.layers.list_style" value={marker??''} disabled={!marker} onChange={e=>apply({marker:e.target.value as LayoutChange['marker']})}>
          {!marker&&<option value="">{t('Custom','Personnalisé')}</option>}
          <option value="number">01, 02, 03</option><option value="letter">A, B, C</option>
          <option value="bullet">{t('Bullets','Puces')}</option>
        </select>
      </label>}
      <label>{t('Text alignment','Texte')}
        <select data-access="layer.align" value={align??''} onChange={e=>apply({align:e.target.value as Layer['align']})}>
          {!align&&<option value="" disabled>{t('Mixed','Mixte')}</option>}
          <option value="left">{t('Left','Gauche')}</option><option value="center">{t('Center','Centré')}</option>
          <option value="right">{t('Right','Droite')}</option>
        </select>
      </label>
    </div>
    {(grid||split||kind==='list')&&<div className="ss-layout-fields">
      {spacing('gap',t('Gap','Écart'),12,56)}
      {spacing('padding',t('Padding','Marge'),20,52)}
    </div>}
    {grid&&<div className="ss-track-actions" role="group" aria-label={t('Grid actions','Actions de grille')}>
      <GridActions {...props} locked={locked} warn={show}/>
    </div>}
    {list&&!marker&&<small>{editor.error.custom}</small>}
    {warning&&<small role="alert">{warning}</small>}
    </div>
  </GroupSection>
}

// Reading geometry rather than storing component state means undo, re-open,
// resize and selecting the same group all show its actual current arrangement.
function readCellAlignment(settings:Settings,heights:number[],format:Format){
  const {members,rows,columns,gap,padding}=settings
  const [w,h]=formatInfo(format)
  const paper=members[0],height=1080*h/w
  const factor=paper.w!/.85/Math.max(1000,height)
  const row=(paper.h!-(2*padding+(rows-1)*gap)*factor)/rows
  for(let i=1;i<members.length;i+=2){
    const head=members[i].y!,body=members[i+1].y!
    const room=row-(body-head)-heights[i+1]
    if(room<.0001)continue
    const start=paper.y!+padding*factor+Math.floor((i-1)/(columns*2))*(row+gap*factor)
    const ratio=(head-start)/room
    return cells.reduce((best,c)=>Math.abs(c-ratio)<Math.abs(best-ratio)?c:best)
  }
  return 0
}
