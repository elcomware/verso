import {EditorSidePanel} from '../editor/EditorSidePanel'
import type { ComponentType, ReactNode } from 'react'
import { Columns3, MoveHorizontal, Globe2, Images, PanelsTopLeft, X } from 'lucide-react'
import type { EditorProps } from '../../app/types'
import { Num } from '../../ui/NumberField'
import type { Page } from '../projects/model'
import { formatInfo } from '../projects/model'
import { CopyScope } from '../publishing/CopyScope'
import type {Guides} from './GuideSettings'
import {backgroundInfo} from './boardView'
import {maxColumns} from './layoutGuides'
import './pageInspector.css'

export type PageView=Guides

type Props={
  x:EditorProps;pg:Page;change:(patch:Partial<Page>)=>void
  hide:()=>void;safe:boolean;toggleSafe:()=>void;view?:PageView
  Section:ComponentType<{title:string;caption?:string;initiallyOpen?:boolean;children:ReactNode}>
}

function ratio(w:number,h:number){
  let a=w,b=h
  while(b)[a,b]=[b,a%b]
  return (w/a)+' : '+(h/a)
}

export function PageInspector({x,pg,change,hide,safe,toggleSafe,Section,view}:Props){
  const {p}=x
  const master=p.pages[x.i]||p.pages[0]
  const [w,h]=formatInfo(p.format)
  const fr=p.locale==='fr'
  const t=(en:string,french:string)=>fr?french:en
  const background=backgroundInfo(pg)
  const open=!!view&&!pg.layers?.length&&!pg[p.locale].title&&!pg[p.locale].body
  const text=(field:'caption'|'alt',label:string)=><>
    <CopyScope page={master} format={p.format} lang={p.locale} field={field} change={change}/>
    <textarea data-access={field==='caption'?'action.canvas.caption':undefined}
      rows={5} aria-label={label} value={pg[p.locale][field]}
      onChange={e=>change({[p.locale]:{...pg[p.locale],[field]:e.target.value}})}/>
  </>
  return <EditorSidePanel side="inspector" className="pe-inspect design-page">
    <div data-panel-heading="true" className="pe-heading">
      {t('Inspector','Inspecteur')}
      <small>Page {x.i+1}</small>
      <span/>
      <button type="button" className="pe-btn" title={t('Close panel','Fermer le panneau')}
        aria-label={t('Close panel','Fermer le panneau')} onClick={hide}><X size={16}/></button>
    </div>
    <Section title="Canvas" caption={t('Canvas','Format')} initiallyOpen>
      <div className="page-spec">
        <span>{t('Format','Format')}</span>
        <b>{p.contentType==='carousel'?t('Carousel','Carrousel'):p.contentType==='poster'
          ?t('Poster','Affiche'):p.contentType==='infographic'?t('Infographic','Infographie')
          :p.contentType==='diagram'?t('Diagram','Schéma'):p.format}</b>
      </div>
      <button className="pe-btn dimensions" data-access="control.size" onClick={()=>x.openTool('Resize')}
        aria-label={t('Resize page','Redimensionner la page')+' · '+w+' × '+h+' px'}>
        <span>{w} px</span><span>{h} px</span>
      </button>
      <div className="page-spec"><span>{t('Aspect ratio','Proportions')}</span><b>{ratio(w,h)}</b></div>
    </Section>
    <Section title="Background" caption={t('Background','Arrière-plan')} initiallyOpen={open}>
      <div className="page-backdrop-source" data-source={background.kind}>
        {background.kind==='solid'
          ? <><i style={{backgroundColor:background.colour}} aria-hidden="true"/><span>{background.colour.toUpperCase()==='#FFFFFF'?t('White','Blanc'):background.colour.toUpperCase()}</span></>
          : <><PanelsTopLeft/><span>{background.kind==='photo'?t('Photo background','Arrière-plan photo'):t('Pattern background','Motif de fond')}</span></>}
      </div>
      <button data-access="action.canvas.colour_and_pattern" className="page-backdrop-choose" onClick={()=>x.openTool('Backgrounds')}>
        {t('Choose background','Choisir un arrière-plan')} <span aria-hidden="true">›</span>
      </button>
      <details className="page-backdrop-more">
        <summary>{t('More photo sources','Autres sources photo')}</summary>
        <button data-access="tool.media" className="pe-btn outline"
          onClick={()=>x.media(picture=>change({picture,background:undefined,shade:0}))}>
          <Images/>{t('Media library','Médiathèque')}
        </button>
        <button data-access="assets.online" className="pe-btn outline" onClick={()=>x.onlineImage(picture=>change({picture,background:undefined,shade:0}))}>
          <Globe2/>{t('Find a free background','Trouver un arrière-plan gratuit')}
        </button>
      </details>
      {(pg.picture||pg.background)&&<>
        <Num text={t('Shade','Ombre')} min={0} max={100} unit="%" value={pg.shade} change={shade=>change({shade})}/>
        <button onClick={()=>change({picture:'',background:undefined})}>{t('Remove photo','Supprimer la photo')}</button>
      </>}
    </Section>
    {view&&<>
      <Section title="Layout" caption={t('Layout','Disposition')} initiallyOpen>
        <div className="page-spec">
          <span>{t('Margins','Marges')}</span>
          <Num text={t('Margins','Marges')} caption={<MoveHorizontal aria-hidden/>} unit="px" min={0} max={view.layout.maxMargin}
            value={view.layout.margin} change={margin=>view.update({layout:true,margin:Math.round(margin)})}/>
        </div>
        <div className="page-spec">
          <span>{t('Columns','Colonnes')}</span>
          <Num text={t('Columns','Colonnes')} caption={<Columns3 aria-hidden/>} min={1} max={maxColumns}
            value={view.layout.columns} change={columns=>view.update({layout:true,columns:Math.round(columns)})}/>
        </div>
        <label className="page-check"><input type="checkbox" checked={view.layout.shown}
          onChange={()=>view.update({layout:!view.layout.shown})}/>
          {t('Show layout guides','Afficher les repères de mise en page')}</label>
        <label className="page-check"><input type="checkbox" checked={safe} onChange={toggleSafe}/>
          {t('Show safe area','Afficher la zone de sécurité')}</label>
      </Section>
      <Section title="Guides" caption={t('Guides','Repères')}>
        <label className="page-check"><input type="checkbox" checked={view.rulers} onChange={()=>view.update({rulers:!view.rulers})}/>
          {t('Show rulers','Afficher les règles')}</label>
        <label className="page-check"><input type="checkbox" checked={view.grid} onChange={()=>view.update({grid:!view.grid})}/>
          {t('Show grid','Afficher la grille')}</label>
      </Section>
    </>}
    <Section title="Copy" caption={t('Copy','Légende')}>{text('caption',t('Caption','Légende'))}</Section>
    <Section title="Accessibility" caption={t('Accessibility','Accessibilité')}>
      {text('alt',t('Image description','Description de l’image'))}
    </Section>
  </EditorSidePanel>
}
