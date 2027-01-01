import { Fragment, useId, useMemo, useState } from 'react'
import {
  ArrowRight, BookOpen, Bookmark, BookmarkCheck, ChartNoAxesCombined, ChevronDown, Film,
  GalleryHorizontalEnd, Image, Network, Newspaper, Plus, RotateCcw, X,
} from 'lucide-react'
import { CategoryField, categoryLabel, usePointFilters } from '../spelling/PointFields'
import { affectedLocks, libraryPoints, maxPoints, pointKey, replacePoints, selectPoint, suggestions, unavailablePoints,
  type Point } from '../../verso-agent/index.ts'
import { platforms } from '../projects/model'
import {usePolicy} from '../../app/Policy'
import {canPrepareWhiteboard} from './whiteboard'
import { versoAgent, formats, analyse, headings, angles, vote,
  type Sentence, type Campaign, type Angle, type Brief, type Kind, type HeadingOptions } from '../../verso-agent/index.ts'

export type Text=(en:string,fr:string)=>string
export type Panel={s:Campaign;change:(patch:Partial<Campaign>)=>void;t:Text}
export const names=(t:Text)=>({
  post:t('Post','Publication'),carousel:t('Carousel','Carrousel'),infographic:t('Infographic','Infographie'),
  diagram:t('Diagram','Diagramme'),video:t('Video','Vidéo'),article:'Article',book:t('Book','Livre')
})
const icons={post:Image,carousel:GalleryHorizontalEnd,infographic:ChartNoAxesCombined,diagram:Network,
  video:Film,article:Newspaper,book:BookOpen}
const angleName=(t:Text)=>({
  question:'Question',problem:t('Problem','Problème'),benefit:t('Benefit','Avantage'),
  steps:t('Steps','Étapes'),contrast:t('Contrast','Contraste'),advice:t('Advice','Conseil')
})
export function Heading({title,sub}:{title:string;sub:string}){
  return <header className="cw-heading"><h2 tabIndex={-1}>{title}</h2><p>{sub}</p></header>
}

function SavedPoints({s,t,change}:Panel) {
  const filters=usePointFilters(t)
  const available=useMemo(()=>suggestions(s),[s.brief.lang,s.brief.topic,s.prefs.facts])
  const matches=filters.query||filters.category?suggestions(s,filters.query,filters.category):available
  const notes=s.brief.facts.filter(n=>n.trim())
  if(!available.length)return null
  return <details className="cw-library"><summary data-access="action.wizard.saved_points">{t('Saved points','Points enregistrés')} ({available.length})<ChevronDown/></summary>
    <p>{t('Select approved text to include it. Topic matches come first. Sources stay private.',
      'Sélectionnez le texte approuvé à inclure. Les points liés au sujet apparaissent en premier. Les sources restent privées.')}</p>
    {filters.fields}
    {!matches.length&&<p role="status">{t('No matching points.','Aucun point trouvé.')}</p>}
    {matches.map(({point:f,matches:score})=>{
      const added=notes.some(n=>pointKey(n)===pointKey(f.text))
      return <button key={f.text} className="cw-text" aria-label={f.text} disabled={added||notes.length>=8} onClick={()=>{
        const next=selectPoint(s,f.text)
        if(next)change(next)
      }}>
        <span><small>{categoryLabel(t,f.category)}{score>0&&t(' · Topic match',' · Lié au sujet')}</small>
          {f.text}{f.source&&<small className="cw-source">{f.source}</small>}</span>
        {added?<small>{t('Added','Ajouté')}</small>:<Plus/>}
      </button>
    })}
  </details>
}
function SavePoint({s,t,change,note,close}:Panel&{note:string;close:()=>void}) {
  const [category,choose]=useState<Point['category']>('fact')
  const [source,set]=useState('')
  const point=note.trim()
  const save=(status:Point['status'])=>{
    const all=libraryPoints(s.prefs.facts)
    if(!point||all.length>=maxPoints||all.some(f=>f.lang===s.brief.lang&&pointKey(f.text)===pointKey(point)))return
    const entry={text:point,lang:s.brief.lang,category,status,...(source.trim()?{source:source.trim()}:{})}
    change(replacePoints(s,[entry,...all]))
    close()
  }
  return <div className="cw-save-point">
    <p>{t('Only approved points can be used. Review saved points in Settings → Writing.',
      'Seuls les points approuvés peuvent être utilisés. Gérez-les dans Paramètres → Rédaction.')}</p>
    <div className="vs-point-filters">
      <CategoryField t={t} value={category} set={choose}/>
      <input data-access="action.wizard.source" data-private-source aria-label="Source" value={source} placeholder={t('Source (optional)','Source (facultative)')} maxLength={160}
        autoComplete="off" onChange={e=>set(e.target.value)}/>
    </div>
    <div className="cw-row">
      <button onClick={close}>{t('Cancel','Annuler')}</button>
      <button onClick={()=>save('pending')}>{t('Save for review','Enregistrer pour vérification')}</button>
      <button className="cw-primary" onClick={()=>save('approved')}>{t('Approve point','Approuver')}</button>
    </div>
  </div>
}

export function BriefPanel({s,change,t}:Panel){
  const b=s.brief, notes=b.facts.length?b.facts:['']
  const stats=analyse(b), has=b.topic.trim().length>1
  const match=versoAgent.explain(b)
  const [bookmark,open]=useState<number>()
  const library=libraryPoints(s.prefs.facts)
  const blocked=unavailablePoints(s)
  function modify(part:Partial<Brief>){
    if(part.lang||part.facts)open(undefined)
    const selectedPoints=part.facts&&s.selectedPoints ?
      s.selectedPoints.filter(f=>part.facts!.some(n=>pointKey(n)===pointKey(f.text))) : s.selectedPoints
    change({brief:{...b,...part},selectedPoints})
  }
  const add=(text:string)=>modify({facts:[...b.facts.filter(n=>n.trim()),text]})
  return <>
    <Heading title={t('What would you like to share?','Que souhaitez-vous partager ?')}
      sub={t('Start with a few words. Add details you want readers to remember.','Commencez par quelques mots. Ajoutez les détails à retenir.')}/>
    <label className="cw-field"><span>{t('Topic or idea','Sujet ou idée')}</span>
      <textarea data-access="action.wizard.topic_or_idea" aria-label={t('Topic or idea','Sujet ou idée')} value={b.topic} rows={3} maxLength={500}
        placeholder={b.lang==='fr'?'Ex. inscriptions scolaires et documents demandés plusieurs fois':'e.g. School admissions, parents, duplicate document requests'}
        onChange={e=>modify({topic:e.target.value, literal:undefined, focus:undefined})}/>
    </label>
    {!has?<div className="cw-examples"><span>{t('Try an example','Exemples')}</span>
      {[[t('School admissions','Inscriptions scolaires'),'School admissions, parents, duplicate document requests','Inscriptions scolaires et pièces demandées plusieurs fois aux parents'],
        [t('Website design','Création de sites'),'Website design for schools','Conception de sites web pour les écoles']].map(([label,en,fr])=>
        <button type="button" key={label} onClick={()=>modify({topic:b.lang==='fr'?fr:en})}>{label}<ArrowRight/></button>)}</div>:
      match.alternatives.length>1?<div className="cw-focus">
        <label className="cw-field"><span>{t('Subject to develop','Sujet à développer')}</span>
          <select value={match.domain??''} onChange={e=>modify({focus:e.target.value})}>
            <option disabled value="">{t('Choose a subject','Choisissez un sujet')}</option>
            {match.alternatives.map(a=><option key={a.domain} value={a.domain}>{a.subject}</option>)}
          </select>
        </label>
        <div className="cw-suggest" role="status">
          {match.cues.length?<span>{t('Based on ','D’après ')}{match.cues.join(' · ')}</span>:
            <span>{t('Several subjects fit. Select one or add your own key points.','Plusieurs sujets conviennent. Choisissez-en un ou ajoutez vos points essentiels.')}</span>}
          <button data-access="action.wizard.use_my_own_topic" className="cw-link" onClick={()=>modify({literal:true})}>{t('Use my own topic','Utiliser mon sujet')}</button>
        </div>
      </div>:
      <div className="cw-suggest" role="status">{stats.recognised?
        <>{t('Suggested subject','Sujet proposé')}<b>{stats.subject}</b>
          <button data-access="action.wizard.use_my_own_topic" className="cw-link" onClick={()=>modify({literal:true})}>{t('Use my own topic','Utiliser mon sujet')}</button></>:
        b.literal?<>{t('Using your topic and key points.','Votre sujet et vos points essentiels.')}
          <button className="cw-link" onClick={()=>modify({literal:undefined})}>{t('Restore suggestion','Rétablir la suggestion')}</button></>:
        t('Add a specific point below so the draft stays grounded in your material.','Ajoutez un point précis ci-dessous pour guider la rédaction.')}</div>}
    <div className="cw-fields">
      <label className="cw-field"><span>{t('Audience','Public')}</span>
        <input maxLength={160} value={b.audience} placeholder={has&&stats.audience||t('Who is this for?','À qui vous adressez-vous ?')}
          onChange={e=>modify({audience:e.target.value})}/></label>
      <label className="cw-field"><span>{t('Writing language','Langue de rédaction')}</span>
        <select value={b.lang} onChange={e=>modify({lang:e.target.value as Brief['lang']})}>
          <option value="en">English</option><option value="fr">Français</option></select></label>
    </div>
    <div className="cw-facts">
      <h3>{t('Key points','Points essentiels')}</h3>
      <p>{t('Add one fact or instruction per line. Bookmark a point to reuse it in this workspace.',
        'Un fait ou une consigne par ligne. Enregistrez les points à réutiliser dans cet espace.')}</p>
      {!!blocked.length&&<p className="cw-unavailable" role="status">{t('Remove unapproved points or review them in Settings → Writing.',
        'Retirez les points non approuvés ou vérifiez-les dans Paramètres → Rédaction.')}</p>}
      {formats.map(kind=>{
        const v=s.variants[kind]
        if(!v)return null
        const locks=affectedLocks(s,v)
        if(!locks)return null
        return <div key={kind} className="cw-save-point">
          <p><strong>{names(t)[kind]}</strong> · {t('Locked text includes a point no longer in use. Unlock it to allow a rewrite.',
            'Un passage verrouillé contient un point retiré. Déverrouillez-le pour permettre la réécriture.')}</p>
          <button className="cw-link" onClick={()=>{
            const sections=v.copy.sections.map((row,i)=>locks.sections[i]?{...row,locked:false}:row)
            const updated={...v,captionLocked:v.captionLocked&&!locks.caption,copy:{...v.copy,sections}}
            change({variants:{...s.variants,[kind]:updated}})
          }}>{t('Unlock affected text','Déverrouiller les passages concernés')}</button>
        </div>
      })}
      {notes.map((note,i)=>{
        const saved=library.find(f=>f.lang===b.lang&&pointKey(f.text)===pointKey(note))
        const rejected=blocked.includes(note)
        const save=saved?t('Saved in library','Enregistré dans la bibliothèque'):t('Save to library','Enregistrer dans la bibliothèque')
        return <Fragment key={i}><div className="cw-row">
          <input aria-label={t('Key point ','Point essentiel ')+(i+1)} value={note} maxLength={220} aria-invalid={rejected}
            placeholder={t('A detail to include in your draft','Un détail à inclure dans le texte')}
            onPaste={e=>{
              const parts=e.clipboardData.getData('text/plain').trim().split(/\r?\n+/).map(v=>v.trim()).filter(Boolean)
              if(parts.length<2||note.trim())return
              e.preventDefault()
              if(notes.length-1+parts.length<=8&&parts.every(v=>v.length<=220))
                modify({facts:[...notes.slice(0,i),...parts,...notes.slice(i+1)]})
              else e.currentTarget.setCustomValidity(t('Use up to eight lines of 220 characters.','Huit lignes de 220 caractères maximum.'))
              e.currentTarget.reportValidity();e.currentTarget.setCustomValidity('')
            }}
            onChange={e=>modify({facts:notes.map((v,n)=>n===i?e.target.value:v)})}/>
          <button title={save} aria-label={save+' '+(i+1)} aria-expanded={bookmark===i}
            disabled={!!saved||!note.trim()||library.length>=maxPoints||rejected}
            onClick={()=>open(bookmark===i?undefined:i)}>{saved?<BookmarkCheck/>:<Bookmark/>}</button>
          {(notes.length>1||rejected)&&<button aria-label={t('Remove point ','Retirer le point ')+(i+1)}
            onClick={()=>modify({facts:notes.filter((_,n)=>i!==n)})}><X/></button>}
        </div>
        {bookmark===i&&<SavePoint t={t} s={s} change={change} note={note} close={()=>open(undefined)}/>}
        </Fragment>
      })}
      <div className="cw-row cw-tools">
        <button data-access="action.wizard.add_point" className="cw-link" disabled={notes.length>=8||notes.some(n=>!n.trim())}
          onClick={()=>add('')}><Plus/>{t('Add point','Ajouter un point')}</button>
        <SavedPoints key={b.lang} s={s} t={t} change={change}/>
      </div>
    </div>
  </>
}
function Actions({brief,choose,t}:{brief:Brief;choose:(v:string)=>void;t:Text}){
  const [ideas,show]=useState<Sentence[]>([])
  const [seed,advance]=useState(0)
  const [state,set]=useState<'ready'|'busy'|'failed'>('ready')
  async function suggest(){
    set('busy')
    try {
      const {loadSpeller}=await import('../spelling/dictionary.ts')
      const options=versoAgent.sentences(brief,await loadSpeller(brief.lang),seed)
      show(options)
      advance(seed+1)
      set(options.length?'ready':'failed')
    } catch {set('failed')}
  }
  const roles={guide:t('Action','Action'),invite:t('Invitation','Invitation'),explain:t('Question','Question')}
  return <div className="cw-actions">
    <button className="cw-link" disabled={state==='busy'} onClick={suggest}><RotateCcw/>
      {state==='busy'?t('Loading dictionary…','Chargement du dictionnaire…'):ideas.length?t('More suggestions','Autres suggestions'):t('Suggest a closing line','Proposer une conclusion')}</button>
    {state==='failed'&&<p role="status">{t('No suggestions available. You can still write your own closing line.','Suggestions indisponibles. Vous pouvez rédiger votre conclusion.')}</p>}
    {ideas.length>0&&<div className="cw-options">{ideas.map(i=><button key={i.role} aria-pressed={brief.action===i.text} onClick={()=>choose(i.text)}>
      <small>{roles[i.role]}</small><span>{i.text}</span></button>)}</div>}
  </div>
}
export function FormatsPanel({s,change,t,available}:{available:Kind[]}&Panel){
  const b=s.brief, stats=analyse(b)
  const rights=usePolicy(),drawing=canPrepareWhiteboard(key=>rights.enabled(key)),drawingHint=useId()
  const summary={post:t('A single visual and caption','Un visuel et une légende'),
    carousel:t('A sequence of slides','Une suite de diapositives'),infographic:t('Key points on one page','Les points sur une page'),
    diagram:t('A step-by-step process','Un processus par étapes'),video:t('A timed storyboard','Un scénario minuté'),
    article:t('A story with sections','Un article structuré'),book:t('A chapter outline','Un plan par chapitre')}
  const modify=(part:Partial<Brief>)=>change({brief:{...b,...part}})
  return <>
    <Heading title={t('Choose your formats','Choisissez vos formats')}
      sub={t('Select one or more. Each gets its own editable draft.','Sélectionnez un ou plusieurs formats. Chacun aura son propre brouillon.')}/>
    <div className="cw-formats">
      {formats.filter(k=>available.includes(k)).map(k=>{
        const Icon=icons[k],checked=s.chosen.includes(k)
        return <label key={k} data-checked={checked}>
          <Icon/><span><b>{names(t)[k]}</b><small>{summary[k]}</small></span>
          <input type="checkbox" aria-label={names(t)[k]} checked={checked} onChange={()=>{
            const chosen=checked?s.chosen.filter(f=>f!==k):[...s.chosen,k]
            change({chosen,active:chosen.includes(s.active)?s.active:chosen[0]??'post'})
          }}/>
        </label>
      })}
    </div>
    <div className="cw-row cw-tools"><button data-access="action.wizard.use_suggestions" className="cw-link" onClick={()=>{
      const rec=stats.kinds.filter(k=>available.includes(k))
      change({chosen:rec.length?rec:['post'],active:rec[0]??'post'})
    }}><RotateCcw/>{t('Use suggestions','Sélection suggérée')}</button>
      <small>{s.chosen.length} {t('selected','sélectionnés')}</small></div>
    {s.chosen.includes('video')&&<label className="cw-field"><span>{t('Video presentation','Présentation vidéo')}</span>
      <select aria-label={t('Video presentation','Présentation vidéo')} aria-describedby={drawingHint} value={b.videoMode??'storyboard'} onChange={e=>modify({videoMode:e.target.value==='whiteboard'?'whiteboard':undefined})}>
        <option value="storyboard">{t('Storyboard · animated slides','Scénario · diapositives animées')}</option>
        <option value="whiteboard" disabled={!drawing}>{t('Whiteboard · drawing hand','Tableau blanc · main dessinante')}</option>
      </select><small id={drawingHint}>{drawing?t('Editable sequential text drawing. No audio is generated.','Tracé séquentiel modifiable. Aucun audio généré.'):t('Whiteboard drawing requires the drawing tools in your plan.','Le dessin nécessite les outils de dessin de votre abonnement.')}</small></label>}
    <div className="cw-fields cw-three">
      <label className="cw-field"><span>{t('Purpose','Objectif')}</span>
        <select value={b.goal} onChange={e=>modify({goal:e.target.value as Brief['goal']})}>
          <option value="guide">{t('Guide readers','Guider')}</option><option value="explain">{t('Explain','Expliquer')}</option>
          <option value="invite">{t('Invite action','Inviter à agir')}</option></select></label>
      <label className="cw-field"><span>{t('Tone','Ton')}</span>
        <select value={b.tone} onChange={e=>modify({tone:e.target.value as Brief['tone']})}>
          <option value="direct">{t('Direct','Direct')}</option><option value="warm">{t('Warm','Chaleureux')}</option>
          <option value="formal">{t('Formal','Formel')}</option></select></label>
      <label className="cw-field"><span>{t('Destination','Destination')}</span>
        <select value={s.platform} onChange={e=>change({platform:e.target.value as Campaign['platform']})}>
          {platforms.map(v=><option key={v} value={v}>{v==='Other'?t('Other','Autre'):v}</option>)}</select></label>
    </div>
    <label className="cw-field"><span>{t('Call to action','Appel à l’action')}</span>
      <input maxLength={220} placeholder={t('Leave blank for a suggestion','Laissez vide pour une suggestion')} value={b.action} onChange={e=>modify({action:e.target.value})}/></label>
    <Actions key={JSON.stringify([b.goal,b.lang,b.tone,b.topic,b.audience,b.literal,b.focus])} brief={b} choose={action=>modify({action})} t={t}/>
  </>
}
export function TitlePanel({s,change,t}:Panel){
  const [exclude,reject]=useState<string[]>([])
  const {prefs,keep}=s
  const [revision,revise]=useState<Pick<HeadingOptions,'style'|'before'>>({})
  const picks=useMemo(()=>headings(s.brief,{...revision,seed:s.seed,keep:keep.trim(),weights:prefs.learn?prefs.weights:{},exclude}),
    [s.brief,s.seed,keep,prefs,exclude,revision])
  const options=useMemo(()=>picks.slice(0,6),[picks])
  const [batch,remember]=useState<string[]>([])
  const report=versoAgent.explain(s.brief,prefs.learn?prefs.weights:{})
  const purpose={guide:t('a guide','un guide'),explain:t('an explanation','une explication'),invite:t('an invitation','une invitation')}
  const style={warm:t('warm','chaleureux'),direct:t('direct','direct'),formal:t('formal','formel')}
  function another(){
    const previous=[...new Set([...exclude,...options.map(p=>p.title),s.title])].filter(Boolean).slice(-36)
    reject(previous)
    remember(previous)
    change({seed:s.seed+1})
  }
  function pick(title:string,angle:Angle){
    change({title,angle})
  }
  return <>
    <Heading title={t('Find your opening','Choisissez votre accroche')}
      sub={t('Choose a starting point or write your own. This headline carries across all formats.',
        'Choisissez une proposition ou rédigez votre titre. Il sera repris dans tous les formats.')}/>
    <label className="cw-field"><span>{t('Headline','Titre')}</span>
      <input value={s.title} maxLength={106} onChange={e=>change({title:e.target.value,angle:undefined})}
        placeholder={t('Write a headline or select one below','Rédigez un titre ou choisissez ci-dessous')}/></label>
    <div className="cw-row cw-retry">
      <input data-access="action.wizard.words_to_keep" value={keep} maxLength={80} aria-label={t('Words to keep','Mots à conserver')}
        placeholder={t('Words to keep in every suggestion','Mots à conserver dans chaque titre')}
        onChange={e=>{change({keep:e.target.value});reject([])}}/>
      <select data-access="action.wizard.headline_style" aria-label={t('Headline style','Style de titre')} value={revision.style??''} onChange={e=>{
        const style=(e.target.value||undefined) as HeadingOptions['style']
        revise(style?{style,before:s.title}:{})
        reject([]);remember([])
      }}>
        <option value="">{t('All styles','Tous les styles')}</option>
        <option value="shorter" disabled={!s.title.trim()}>{t('Shorter','Plus court')}</option>
        <option value="formal">{t('More formal','Plus formel')}</option>
        <option value="direct">{t('More direct','Plus direct')}</option>
      </select>
      <button onClick={another}><RotateCcw/>{t('More ideas','Autres idées')}</button>
    </div>
    <div className="cw-options">
      {options.map(p=><button key={p.title} aria-pressed={s.title===p.title} onClick={()=>pick(p.title,p.angle)}>
        <small>{angleName(t)[p.angle]}</small><span>{p.title}</span></button>)}
      {!options.length&&<div className="cw-suggest">{t('No more matches. Edit the required words or write a headline.','Modifiez les mots à conserver ou rédigez un titre.')}
        {!!batch.length&&<button onClick={()=>{reject([]);remember([])}}>{t('Show previous ideas','Revoir les idées')}</button>}</div>}
    </div>
    {!!options.length&&<details className="cw-why">
      <summary>{t('Why these headlines?','Pourquoi ces titres ?')}<ChevronDown/></summary>
      <p>{t('The first available angle is ','Le premier angle disponible est ')}<b>{angleName(t)[options[0].angle]}</b>.
        {' '}{t('Your brief calls for ','Votre demande concerne ')}{purpose[s.brief.goal]}{t(' in a ',' sur un ton ')}
        {style[s.brief.tone]}{t(' tone.','.')}</p>
      {report.cues.length>0&&<p>{t('Topic clues','Indices du sujet')} · {report.cues.join(' · ')}</p>}
      <p>{prefs.learn&&Object.values(prefs.weights).some(Boolean)?
        t('Your saved choices also affect the order. Adjust them below.','Vos préférences influencent aussi le classement. Modifiez-les ci-dessous.'):
        t('No personal ranking is applied.','Aucun classement personnalisé ne s’applique.')}</p>
      {!!exclude.length&&<p>{t('Previously shown titles excluded','Titres déjà proposés et écartés')} · {exclude.length}</p>}
    </details>}
    <details className="cw-prefs"><summary data-access="action.wizard.suggestion_preferences">{t('Suggestion preferences','Préférences de suggestion')}<ChevronDown/></summary>
      <label><input type="checkbox" checked={prefs.learn} onChange={()=>change({prefs:{...prefs,learn:!prefs.learn}})}/>
        {t('Rank future ideas by the styles I choose in this workspace.','Classer les idées selon mes choix dans cet espace.')}</label>
      {prefs.learn&&<div className="cw-weights">{angles.map(a=><div key={a}><span>{angleName(t)[a]}</span>
        <button aria-label={t('Less ','Moins ')+angleName(t)[a]} onClick={()=>change({prefs:vote(prefs,a,-1)})}>−</button>
        <output>{prefs.weights[a]||0}</output><button aria-label={t('More ','Plus ')+angleName(t)[a]} onClick={()=>change({prefs:vote(prefs,a,1)})}>+</button>
      </div>)}</div>}
      <button className="cw-link" onClick={()=>change({prefs:{...prefs,weights:{}}})}>{t('Reset preferences','Réinitialiser le classement')}</button>
    </details>
  </>
}
