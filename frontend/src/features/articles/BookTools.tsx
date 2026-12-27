import { useState } from 'react'
import { Bookmark, BookOpen, Plus } from 'lucide-react'
import { articleIssue, makeBlock, type Block } from './articleText.ts'
import type { Article } from './articlePlan.ts'
import { articleBook } from './articleBook.ts'
import { defaultLayout, partNames, roleNames, type BookLayout, type Columns, type PrintBlock } from './bookDesign.ts'
import { bookCoverSVG } from './bookCover.ts'
import './bookTools.css'

export function BookProperties({value=defaultLayout,onChange,fr}:{
  value?:BookLayout;onChange:(v:BookLayout)=>void;fr:boolean
}) {
  const t=(en:string,f:string)=>fr?f:en
  const patch=(p:Partial<BookLayout>)=>onChange({...value,...p})
  return <section className="bk-design">
    <h3><BookOpen size={16}/>{t('Page layout','Mise en page')}</h3>
    <label>{t('Author or organisation','Auteur ou organisme')}
      <input value={value.author} maxLength={160} onChange={e=>patch({author:e.target.value})}/>
    </label>
    <div className="bk-pair">
      <label>{t('Paper','Format')}
        <select value={value.paper||'A4'} onChange={e=>patch({paper:e.target.value as BookLayout['paper']})}>
          <option>A4</option><option>A5</option><option>Letter</option>
        </select>
      </label>
      <label>{t('Columns','Colonnes')}
        <select value={value.columns} onChange={e=>patch({columns:+e.target.value as Columns})}>
          {[1,2,3].map(n=><option key={n}>{n}</option>)}
        </select>
      </label>
    </div>
    <div className="bk-pair">
      <label>{t('Page style','Style de page')}
        <select value={value.style} onChange={e=>patch({style:e.target.value as BookLayout['style']})}>
          <option value="classic">{t('Classic','Classique')}</option><option value="modern">{t('Modern','Moderne')}</option>
          <option value="journal">{t('Journal','Revue')}</option>
        </select>
      </label>
      <label>{t('Accent','Accent')}<input type="color" value={value.accent} onChange={e=>patch({accent:e.target.value})}/></label>
    </div>
    <label className="bk-toggle"><input type="checkbox" checked={value.toc} onChange={e=>patch({toc:e.target.checked})}/>
      {t('Table of contents','Sommaire')}</label>
  </section>
}
type PrintProps={block:Block;fr:boolean;accent:string;patch:(next:PrintBlock)=>void;insert:(block:Block)=>void;full:boolean}
const inserts=[
  ['front','Front matter','Pages liminaires'],['body','Main text','Corps du livre'],['back','Back matter','Annexes'],
  ['section','Section','Section'],['article','Article','Article'],['law','Law','Loi'],['point','Point','Point'],
  ['inset','Inset','Encart'],['callout','Callout','Encadré'],['divider','Divider','Séparateur'],['pagebreak','Page break','Saut de page']
]
export function BookBlockTools({block,fr,accent,patch,insert,full}:PrintProps) {
  const [type,choose]=useState('article')
  const t=(en:string,f:string)=>fr?f:en
  const p=block.print||{}
  const edit=(values:PrintBlock)=>patch({...p,...values})
  const chapter=block.kind==='h2'
  function add() {
    const part=Object.hasOwn(partNames,type)?type as PrintBlock['part']:undefined
    const role=Object.hasOwn(roleNames,type)?type as PrintBlock['role']:undefined
    const kind=part?'h2':role?(role==='point'?'paragraph':role==='inset'?'callout':'h3'):type as Block['kind']
    const print:PrintBlock={part,role}
    if(kind==='callout')print.mark='circle'
    if(kind==='divider')print.rule='solid'
    insert({...makeBlock(kind),print})
  }
  return <div className="bk-block">
    <div className="bk-add-line"><span>{t('Insert after selection','Insérer après la sélection')}</span>
    <div className="bk-insert"><select aria-label={t('Insert after selection','Insérer après la sélection')} value={type}
      onChange={e=>choose(e.target.value)}>
      {inserts.map(([value,en,f])=><option value={value} key={value}>{t(en,f)}</option>)}
    </select>
    <button type="button" onClick={add} disabled={full}><Plus size={15}/>{t('Insert','Insérer')}</button></div></div>
    {chapter && <div className="bk-pair">
      <label>{t('Book part','Partie')}<select value={p.part||''} onChange={e=>edit({part:e.target.value as PrintBlock['part']||undefined})}>
        <option value="">{t('Continue','Suite')}</option>
        {Object.entries(partNames).map(([v,name])=><option key={v} value={v}>{name[fr?1:0]}</option>)}
      </select></label>
      <label>{t('Section colour','Couleur de section')}<input type="color" value={p.accent||accent} onChange={e=>edit({accent:e.target.value})}/></label>
    </div>}
    {block.kind==='divider'?<label>{t('Divider style','Trait')}
      <select value={p.rule||'solid'} onChange={e=>edit({rule:e.target.value as PrintBlock['rule']})}>
        {['solid','double','dotted','dashed','ornament'].map((v,i)=><option key={v} value={v}>{(fr?
          ['Simple','Double','Pointillé','Tirets','Ornement']:['Solid','Double','Dotted','Dashed','Ornament'])[i]}</option>)}
      </select>
    </label>:block.kind!=='pagebreak'&&<div className="bk-pair">
      <label>{t('Numbering','Numérotation')}<select value={p.role||''} onChange={e=>edit({role:e.target.value as PrintBlock['role']||undefined})}>
        <option value="">{t('None','Aucune')}</option>
        {Object.entries(roleNames).map(([v,name])=><option key={v} value={v}>{name[fr?1:0]}</option>)}
      </select></label>
      <label>{t('Marker','Repère')}<select value={p.mark||''} onChange={e=>edit({mark:e.target.value as PrintBlock['mark']||undefined})}>
        <option value="">{t('None','Aucun')}</option>
        {['circle','square','diamond','check','number','bar'].map((v,i)=><option key={v} value={v}>
          {(fr?['Cercle','Carré','Losange','Coche','Chiffre','Trait']:['Circle','Square','Diamond','Check','Number','Bar'])[i]}</option>)}
      </select></label>
    </div>}
    {block.kind!=='pagebreak'&&<>
      {!chapter&&<label>{t('Block columns','Colonnes du bloc')}<select value={p.columns||''}
        onChange={e=>edit({columns:+e.target.value as Columns||undefined})}>
        <option value="">{t('Use page layout','Selon la page')}</option>
        {[1,2,3].map(n=><option key={n}>{n}</option>)}
      </select></label>}
      <label><span><Bookmark size={12}/> {t('Bookmark','Signet')}</span>
        <input aria-label={t('Bookmark','Signet')} maxLength={72} value={p.bookmark||''} onChange={e=>edit({bookmark:e.target.value||undefined})}/>
      </label>
    </>}
  </div>
}

export function BookPreview({a,fr}:{a:Article;fr:boolean}) {
  const issue=articleIssue(a.blocks,fr,true)
  const cover=a.layout?.cover
  return <div className="bk-preview">
    {cover && <img alt={fr?'Couverture dépliée':'Cover spread'}
      src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(bookCoverSVG(cover,a.title,a.layout?.author||'',a.layout?.paper))}/>}
    {issue?<p role="status">{issue}</p>:<iframe title={fr?'Pages du livre':'Book pages'} sandbox="" srcDoc={articleBook(a,fr)}/>}
  </div>
}
