import { InspectorFold } from '../editor/InspectorFold'
import { useState } from 'react'
import { Bookmark, BookOpen, LayoutPanelTop, Plus, Printer } from 'lucide-react'
import { makeBlock, type Block } from './articleText.ts'
import { defaultLayout, roleNames, bookMargins, type BookMargins, type BookLayout, type Columns, type PrintBlock } from './bookDesign.ts'
import { Num } from '../../ui/NumberField'
import './bookTools.css'

export function BookProperties({value=defaultLayout,onChange,fr}:{
  value?:BookLayout;onChange:(v:BookLayout)=>void;fr:boolean
}) {
  const t=(en:string,f:string)=>fr?f:en
  const patch=(p:Partial<BookLayout>)=>onChange({...value,...p})
  const margins=bookMargins(value)
  const margin=(p:Partial<BookMargins>)=>patch({margins:{...margins,...p}})
  const fields:[keyof Omit<BookMargins,'mirror'>,string][]=[
    ['top',t('Top','Haut')],['bottom',t('Bottom','Bas')],
    ['inside',margins.mirror?t('Inside','Intérieure'):t('Left','Gauche')],
    ['outside',margins.mirror?t('Outside','Extérieure'):t('Right','Droite')],
  ]
  return <section className="bk-design">
    <InspectorFold icon={LayoutPanelTop} title={t('Page layout','Mise en page')} summary={value.paper||'A4'}>
      <div className="bk-pair">
        <label>{t('Paper','Format')}
          <select data-access="action.articles.paper" value={value.paper||'A4'} onChange={e=>patch({paper:e.target.value as BookLayout['paper']})}>
            <option>A4</option><option>A5</option><option>Letter</option>
          </select>
        </label>
        <label>{t('Columns','Colonnes')}
          <select data-access="action.articles.columns" value={value.columns} onChange={e=>patch({columns:+e.target.value as Columns})}>
            {[1,2,3].map(n=><option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="bk-pair">
        <label>{t('Page style','Style de page')}
          <select data-access="action.articles.page_style" value={value.style} onChange={e=>patch({style:e.target.value as BookLayout['style']})}>
            <option value="classic">{t('Classic','Classique')}</option><option value="modern">{t('Modern','Moderne')}</option>
            <option value="journal">{t('Journal','Revue')}</option>
          </select>
        </label>
        <label>{t('Accent','Accent')}<input data-access="action.articles.accent" type="color" value={value.accent} onChange={e=>patch({accent:e.target.value})}/></label>
      </div>
    </InspectorFold>
    <InspectorFold icon={LayoutPanelTop} title={t('Page margins','Marges de page')} summary={value.margins?t('Custom','Personnalisées'):t('Paper defaults','Par défaut')}>
      <label className="bk-toggle"><input type="checkbox" checked={!!margins.mirror}
        onChange={e=>margin({mirror:e.target.checked})}/>{t('Mirror margins','Marges en miroir')}</label>
      <div className="bk-margin-fields">
        {fields.map(([field,label])=><Num key={field} text={label+' '+t('margin in mm','(mm)')} caption={label} unit="mm"
          min={8} max={32} value={margins[field]} change={n=>margin({[field]:Math.round(n)})}
          stepLabels={[t('Decrease','Diminuer')+' '+label,t('Increase','Augmenter')+' '+label]}/>)}
      </div>
      <small>{t('Print margins at trim size. Wide editor sheets approximate facing pages; printed page breaks may differ. EPUB reflows.',
        'Marges au format de coupe. Les pages larges de l’éditeur simulent les vis-à-vis ; la pagination imprimée peut différer. EPUB adaptable.')}</small>
      {value.margins&&<button className="sb" type="button" onClick={()=>patch({margins:undefined})}>{t('Reset to paper margins','Rétablir les marges du format')}</button>}
    </InspectorFold>
    <InspectorFold icon={BookOpen} title={t('Book details','Détails du livre')} summary={value.author}>
      <label>{t('Author or organisation','Auteur ou organisme')}
        <input value={value.author} maxLength={160} onChange={e=>patch({author:e.target.value})}/>
      </label>
      <label className="bk-toggle"><input data-access="action.articles.table_of_contents" type="checkbox" checked={value.toc} onChange={e=>patch({toc:e.target.checked})}/>
        {t('Table of contents','Sommaire')}</label>
    </InspectorFold>
  </section>
}
type PrintProps={block:Block;part:NonNullable<PrintBlock['part']>;fr:boolean;accent:string;patch:(next:PrintBlock)=>void;insert:(block:Block)=>void;full:boolean}
const inserts=[
  ['section','Section','Section'],['article','Article','Article'],['law','Law','Loi'],['point','Point','Point'],
  ['inset','Inset','Encart'],['callout','Callout','Encadré'],['divider','Divider','Séparateur'],['pagebreak','Page break','Saut de page']
]
const unnumbered=inserts.filter(([value])=>['inset','callout','divider','pagebreak'].includes(value))
export function BookBlockTools({block,part,fr,accent,patch,insert,full}:PrintProps) {
  const [selection,choose]=useState('article')
  const main=part==='body'
  const choices=main?inserts:unnumbered
  const type=choices.some(([v])=>v===selection)?selection:'callout'
  const t=(en:string,f:string)=>fr?f:en
  const p=block.print||{}
  const edit=(values:PrintBlock)=>patch({...p,...values})
  const chapter=block.kind==='h2'
  function add() {
    const role=Object.hasOwn(roleNames,type)?type as PrintBlock['role']:undefined
    const kind=role?(role==='point'?'paragraph':role==='inset'?'callout':'h3'):type as Block['kind']
    const print:PrintBlock={role}
    if(kind==='callout')print.mark='circle'
    if(kind==='divider')print.rule='solid'
    insert({...makeBlock(kind),print})
  }
  return <div className="bk-block">
    <InspectorFold icon={Plus} title={t('Insert a block','Insérer un bloc')}>
      <div className="bk-add-line"><span>{t('Insert after selection','Insérer après la sélection')}</span>
      <div className="bk-insert"><select data-access="action.articles.insert_after_selection" aria-label={t('Insert after selection','Insérer après la sélection')} value={type}
        onChange={e=>choose(e.target.value)}>
        {choices.map(([value,en,f])=><option value={value} key={value}>{t(en,f)}</option>)}
      </select>
      <button data-access="action.articles.insert" type="button" onClick={add} disabled={full}><Plus size={15}/>{t('Insert','Insérer')}</button></div></div>
    </InspectorFold>
    {block.kind!=='pagebreak'&&<InspectorFold icon={Printer} title={t('Print settings','Impression')}>
      {block.kind==='image'&&<label className="bk-toggle"><input type="checkbox" checked={!!p.photoPage}
        onChange={e=>edit({photoPage:e.target.checked||undefined})}/>{t('Full-page photo','Photo pleine page')}</label>}

      {chapter && <div className="bk-pair">
        <label>{main?t('Section colour','Couleur de section'):t('Heading colour','Couleur du titre')}<input type="color" value={p.accent||accent} onChange={e=>edit({accent:e.target.value})}/></label>
      </div>}
      {block.kind==='divider'?<label>{t('Divider style','Trait')}
        <select data-access="action.articles.divider_style" value={p.rule||'solid'} onChange={e=>edit({rule:e.target.value as PrintBlock['rule']})}>
          {['solid','double','dotted','dashed','ornament'].map((v,i)=><option key={v} value={v}>{(fr?
            ['Simple','Double','Pointillé','Tirets','Ornement']:['Solid','Double','Dotted','Dashed','Ornament'])[i]}</option>)}
        </select>
      </label>:<div className="bk-pair">
        {main&&<label>{t('Numbering','Numérotation')}<select data-access="action.articles.numbering" value={p.role||''} onChange={e=>edit({role:e.target.value as PrintBlock['role']||undefined})}>
          <option value="">{t('None','Aucune')}</option>
          {Object.entries(roleNames).map(([v,name])=><option key={v} value={v}>{name[fr?1:0]}</option>)}
        </select></label>}
        <label>{t('Marker','Repère')}<select data-access="action.articles.marker" value={p.mark||''} onChange={e=>edit({mark:e.target.value as PrintBlock['mark']||undefined})}>
          <option value="">{t('None','Aucun')}</option>
          {['circle','square','diamond','check','number','bar'].map((v,i)=><option key={v} value={v}>
            {(fr?['Cercle','Carré','Losange','Coche','Chiffre','Trait']:['Circle','Square','Diamond','Check','Number','Bar'])[i]}</option>)}
        </select></label>
      </div>}
      {!chapter&&<label>{t('Block columns','Colonnes du bloc')}<select data-access="action.articles.block_columns" value={p.columns||''}
        onChange={e=>edit({columns:+e.target.value as Columns||undefined})}>
        <option value="">{t('Use page layout','Selon la page')}</option>
        {[1,2,3].map(n=><option key={n}>{n}</option>)}
      </select></label>}
      <label><span><Bookmark size={12}/> {t('Bookmark','Signet')}</span>
        <input data-access="action.articles.bookmark" aria-label={t('Bookmark','Signet')} maxLength={72} value={p.bookmark||''} onChange={e=>edit({bookmark:e.target.value||undefined})}/>
      </label>
    </InspectorFold>}
  </div>
}
