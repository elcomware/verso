import {useState} from 'react'
import type {EditorProps} from '../../app/types'
import {stack,content} from '../layers/layers'
import type {Frame,Interaction} from './model'
import {usePolicy} from '../../app/Policy'

export function FrameSettings({x,layerId,close}:{x:EditorProps;layerId?:string;close:()=>void}){
  const policy=usePolicy()
  const {p,i}=x
  const page=p.pages[i]??p.pages[0]
  const t=(en:string,fr:string)=>p.locale==='fr'?fr:en
  const [frame,set]=useState<Frame>(page.frame??{})
  const [layers,replace]=useState(()=>stack(page))
  const visible=layers.filter(l=>!l.hidden && l.id!=='wash' && (l.kind!=='brand'||page.logo!=='none')
    && (l.kind!=='text'||content(page,l,p.locale).trim()))
  const [id,select]=useState(layerId)
  const layer=visible.find(l=>l.id===id)??visible[0]
  const [start,first]=useState(p.mockup?.start??'')
  const links=layer?.interaction??{}
  const patch=(v:Interaction)=>replace(layers.map(l=>l===layer?{...l,interaction:{...links,...v}}:l))
  const options=p.pages.map((pg,n)=><option key={pg.id} value={pg.id}>
    {n+1} · {(pg.id===page.id?frame:pg.frame)?.name||pg[p.locale].title||t('Frame','Écran')+' '+(n+1)}
  </option>)
  const missing=(value?:string)=>value&&!p.pages.some(page=>page.id===value)
    ?<option value={value}>{t('Missing page','Page manquante')}</option>:null
  const choice=(key:'role'|'pin'|'hover',label:string,items:Record<string,string>)=>
    <label>{label}<select value={links[key]??''} onChange={e=>patch({[key]:e.target.value||undefined})}>
      {Object.entries(items).map(([v,name])=><option key={v} value={v}>{name}</option>)}
    </select></label>
  return <form className="proto-form" onSubmit={e=>{
    e.preventDefault()
    if(!policy.can('projects.write')||!policy.requireAccess('create.mockup'))return
    const pages=p.pages.map(pg=>pg===page?{...pg,frame,layers:layers===stack(pg)?pg.layers:layers}:pg)
    x.edit({pages,mockup:{...p.mockup!,start:start||undefined}})
    close()
  }}>
    <fieldset>
      <legend>{t('Frame','Écran')} {i+1}</legend>
      <label>{t('Frame name','Nom de l’écran')}
        <input value={frame.name??''} maxLength={60} onChange={e=>set({...frame,name:e.target.value})}/>
      </label>
      <label>{t('Start page','Page de départ')}
        <select value={start} onChange={e=>first(e.target.value)}>
          <option value="">{t('First page','Première page')}</option>{missing(start)}{options}
        </select>
      </label>
<label>{t('Responsive layout','Mise en page adaptative')}
        <select value={frame.layout??'free'} onChange={e=>set({...frame,layout:e.target.value as Frame['layout']})}>
          <option value="free">{t('Free position','Position libre')}</option>
          <option value="stack">{t('Vertical stack','Pile verticale')}</option>
          <option value="grid">{t('Grid','Grille')}</option>
          <option value="flow">{t('Wrapping row','Ligne flexible')}</option>
        </select>
      </label>
      {frame.layout && frame.layout!=='free' && <label>{t('Gap (px)','Écart (px)')}
        <input type="number" min={0} max={240} value={frame.gap??16} onChange={e=>set({...frame,gap:Number(e.target.value)})}/>
      </label>}
      <small>{t('Free position keeps the canvas proportions. Other layouts follow layer order and scroll with the page.',
        'La position libre garde les proportions. Les autres dispositions suivent l’ordre des calques et défilent avec la page.')}</small>
    </fieldset>
    <fieldset>
      <legend>Interaction</legend>
      {layer?<><label>{t('Object','Objet')}
        <select value={layer.id} onChange={e=>select(e.target.value)}>
          {visible.map((l,n)=><option value={l.id} key={l.id}>{n+1} · {l.name||content(page,l,p.locale).slice(0,50)||l.kind}</option>)}
        </select>
      </label>
      <label>{t('Go to page','Aller à la page')}
        <select value={links.target??''} onChange={e=>patch({target:e.target.value||undefined})}>
          <option value="">{t('No link','Aucun lien')}</option>{missing(links.target)}{options}
        </select>
      </label>
      <label>{t('Accessible label','Libellé accessible')}
        <input value={links.alt??''} maxLength={256} onChange={e=>patch({alt:e.target.value})}/>
      </label>
      {choice('role',t('Role','Rôle'),{'':t('Automatic','Automatique'),heading:t('Heading','Titre'),
        paragraph:t('Paragraph','Paragraphe'),section:'Section',decorative:t('Decoration','Décoration')})}
      {(!frame.layout||frame.layout==='free')&&choice('pin',t('Horizontal resizing','Ajustement horizontal'),
        {'':t('Scale','Échelle'),left:t('Pin left','À gauche'),right:t('Pin right','À droite'),stretch:t('Stretch','Étirer')})}
      {links.target&&choice('hover',t('Hover & focus','Survol et focus'),
        {'':t('None','Aucun'),lift:t('Lift','Soulever'),dim:t('Dim','Atténuer')})}</>:<p>
        {t('Add text, an image or a shape on the canvas to create a link.',
        'Ajoutez du texte, une image ou une forme sur la page pour créer un lien.')}</p>}
    </fieldset>
    <footer><button type="button" onClick={close}>{t('Cancel','Annuler')}</button>
      <button className="proto-primary" type="submit" disabled={!policy.can('projects.write')}>{t('Apply','Appliquer')}</button>
    </footer>
  </form>
}
