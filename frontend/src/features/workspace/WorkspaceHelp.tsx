import { ActionIcon } from '../../ui/ActionIcon'
import { lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight, ArrowUpRight, BookOpen, CalendarDays, ChevronRight, FilePenLine, Film,
  FolderClosed, Keyboard, Layers, LayoutTemplate, PackageOpen, Search, Settings2,
  Trash2, type LucideIcon,
} from 'lucide-react'
import type { Nav } from '../../app/types'
import type { Modes } from '../creation/CreationModes'
import { usePolicy } from '../../app/Policy'
import { IntroTour, tourTitle } from './IntroTour'
import { Dialog } from '../../ui/UI'
import './workspaceHelp.css'

const DiagnosticSettings = lazy(()=>import('../diagnostics/DiagnosticSettings'))
const contact = 'contact@elcomware.com'
type Props = {
  go:Nav; build:()=>void; openFile:()=>void; modes:Modes; schedule:boolean; fr:boolean
  centre:boolean; expand:()=>void; close:()=>void; diagnostics:boolean
}
type Guide = {
  id:string; icon:LucideIcon; title:string; hint?:string; advice:string
  action?:string; run?:()=>void; more?:ReactNode
}
const norm=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()

export function WorkspaceHelp({go,build,openFile,modes,schedule,fr,centre,expand,close,diagnostics}:Props) {
  const [tour, showTour] = useState(false)
  const [query, search] = useState('')
  const [topic, select] = useState<Guide>()
  const input = useRef<HTMLInputElement>(null)
  const t=(en:string,french:string)=>fr?french:en
  const {can,enabled} = usePolicy()
  const media = can('assets.read') && enabled('menu.media')
  const planning = schedule && enabled('menu.planner')
  const writing = modes.some(([route])=>route==='articles'&&enabled(route))
  const books = modes.some(([route])=>route==='books'&&enabled(route))
  const shortcuts = [
    [t('Search Verso','Rechercher dans Verso'),'Ctrl K'],[t('Find an editor tool','Trouver un outil'),'Ctrl /'],
    [t('Save project','Enregistrer'),'Ctrl S'],[t('Undo','Annuler'),'Ctrl Z'],[t('Redo','Rétablir'),'Ctrl Shift Z'],
  ]
  const start:Guide = {
    id:'start', icon:centre?FolderClosed:LayoutTemplate,
    title:centre?t('Start a project','Démarrer un projet'):t('Create your first project','Créer votre premier projet'),
    hint:t('Choose a format or open a starter.','Choisissez un format ou ouvrez un modèle.'),
    advice:t('Choose New content on Home. Select a format, then a template or a blank page. A starter opens as an editable copy.',
      'Sur l’accueil, choisissez Nouveau contenu, puis un format et un modèle ou une page vierge. Vous modifiez une copie du modèle.'),
    action:t('Browse templates','Parcourir les modèles'),run:()=>go('create'),
  }
  const packs:Guide = {
    id:'packs',icon:PackageOpen,
    title:centre?t('Media and packs','Médias et packs'):t('Import projects and packs','Importer des projets et des packs'),
    hint:t('Add images, voices and 3D models.','Ajoutez images, voix et modèles 3D.'),
    advice:t('Choose Open file on Home. Open a .verso project or review a .versopack collection. Check the licence and destination before installing. Installed packs appear in the Pack store.',
      'Sur l’accueil, choisissez Ouvrir un fichier. Ouvrez un projet .verso ou vérifiez un pack .versopack. Vérifiez la licence et la destination avant l’installation. Retrouvez les packs dans la boutique.'),
    action:centre?t('Open my projects','Ouvrir mes projets'):t('Open file','Ouvrir un fichier'),
    run:centre?()=>go('projects'):openFile,
    more:media?<button className="sb" onClick={()=>go('media')}>{t('Media library','Médiathèque')}</button>:undefined,
  }
  const release:Guide = {
    id:'plan',icon:CalendarDays,title:centre?t('Publish','Publier'):t('Plan a release','Planifier une publication'),
    hint:t('Connect channels and review posts.','Connectez vos comptes et vérifiez les publications.'),
    advice:t('In Publish, choose a destination, write a caption and check the preview. Review the date and time zone in Planner. A manual reminder leaves posting to you.',
      'Dans Publier, choisissez la destination, rédigez la légende et vérifiez l’aperçu. Dans Planning, contrôlez la date et le fuseau horaire. Un rappel manuel vous laisse le soin de publier.'),
    action:t('Open planner','Ouvrir le planning'),run:()=>go('planner'),
  }
  const keyboard:Guide = {
    id:'keys',icon:Keyboard,title:t('Keyboard shortcuts','Raccourcis clavier'),
    advice:t('These commands depend on the active editor.','Ces commandes dépendent de l’éditeur actif.'),
    more:<dl>{shortcuts.map(([name,chord])=><div key={name}><dt>{name}</dt><dd>
      {chord.split(' ').map(key=><kbd key={key}>{key==='Ctrl'&&navigator.platform.startsWith('Mac')?'⌘':key}</kbd>)}
    </dd></div>)}</dl>,
  }
  const design:Guide = {
    id:'design',icon:Layers,title:t('Design','Création'),hint:t('Work with pages, layers and guides.','Utilisez les pages, calques et repères.'),
    advice:t('Select a layer on the left and adjust its properties on the right. Double-click text to edit it. Drag the tool grip to move the toolbar. Press Home on the grip to dock it.',
      'Sélectionnez un calque à gauche et réglez ses propriétés à droite. Double-cliquez pour modifier le texte. Déplacez la barre avec la poignée. La touche Début sur la poignée rétablit sa position.'),
    action:t('Open my projects','Ouvrir mes projets'),run:()=>go('projects'),
  }
  const cards:Guide[]=[start,packs,design]
  if(writing||books)cards.push({
    id:'write',icon:BookOpen,title:t('Write','Écrire'),hint:t('Edit articles and lay out a book.','Rédigez des articles et composez un livre.'),
    advice:t('Choose Articles or Books from New content. Save a draft to resume editing later. Save a .verso file to take an editable copy to another device.',
      'Dans Nouveau contenu, choisissez Articles ou Livres. Enregistrez un brouillon pour le reprendre ou exportez un fichier .verso pour continuer sur un autre appareil.'),
    action:writing?t('Articles','Articles'):t('Books','Livres'),run:()=>go(writing?'articles':'books'),
    more:writing&&books?<button className="sb" onClick={()=>go('books')}>{t('Books','Livres')}</button>:undefined,
  })
  if(enabled('video'))cards.push({
    id:'video',icon:Film,title:t('Video and animation','Vidéo et animation'),hint:t('Trim clips or build a scene.','Découpez des plans ou créez une scène.'),
    advice:t('Start a video, import footage and use Cut to trim a clip. Add captions, check the timeline and export your movie.',
      'Créez une vidéo, importez vos plans et ajustez leur durée. Ajoutez des sous-titres, vérifiez le montage et exportez le film.'),
    action:t('Browse videos','Voir les vidéos'),run:()=>go('videos'),
  })
  if(planning)cards.push(release)
  const troubleshoot:Guide = {
    id:'trouble',icon:Settings2,title:t('Troubleshoot a problem','Résoudre un problème'),
    advice:t('Keep unsaved work open. Check free space and save a .verso copy before restarting.','Gardez le projet ouvert. Vérifiez l’espace libre et enregistrez une copie .verso avant de redémarrer.'),
    action:t('Open settings','Ouvrir les paramètres'),run:()=>go('settings'),
    more:diagnostics?<Suspense fallback={null}><DiagnosticSettings fr={fr}/></Suspense>:<p>{t('Device diagnostics are available in Preferences on a local desktop profile.','Le diagnostic de l’appareil est disponible dans les préférences du profil local sur ordinateur.')}</p>,
  }
  const guides:Guide[]=[...cards,keyboard,troubleshoot,{
    id:'recover',icon:Trash2,title:t('Recover a project','Restaurer un projet'),
    advice:t('Open Trash and choose Restore to return a saved project to this device. Check scheduled releases separately.',
      'Dans la corbeille, choisissez Restaurer pour récupérer le projet sur cet appareil. Vérifiez séparément les publications programmées.'),
    action:t('Open Trash','Ouvrir la corbeille'),run:()=>go('trash'),
  },{
    id:'preferences',icon:Settings2,title:t('Manage your workspace','Gérer votre espace'),
    advice:t('Use the account menu at the top for language and appearance. Use Settings for workspace preferences and the time zone.',
      'Le menu du compte en haut permet de choisir la langue et le thème. Utilisez les paramètres pour régler les préférences et le fuseau horaire.'),
    action:t('Open settings','Ouvrir les paramètres'),run:()=>go('settings'),
  }]
  if(can('projects.write')&&enabled('create.carousel'))guides.push({
    id:'builder',icon:FilePenLine,title:t('Start with text','Commencer par un texte'),
    advice:t('Paste one idea per line in Build from text to turn a draft into an editable carousel.',
      'Collez une idée par ligne dans Créer à partir du texte pour obtenir un carrousel modifiable.'),
    action:t('Create a carousel','Créer un carrousel'),run:build,
  })
  if(media)guides.push({
    id:'photos',icon:PackageOpen,title:t('Find and use photos','Trouver des photos'),
    advice:t('Open Media library. Use Find media to search and check the licence and credit before publishing. Choose On device for local photos.',
      'Dans la médiathèque, choisissez Rechercher des médias. Vérifiez les droits et les crédits avant de publier. Choisissez Sur cet appareil pour vos photos locales.'),
    action:t('Media library','Médiathèque'),run:()=>go('media'),
  })
  const quick=[start,packs,...(planning?[release]:[]),keyboard]
  const q=norm(query)
  const results=guides.filter(g=>norm([g.title,g.hint,g.advice,g.action,...(g.id==='keys'?shortcuts.flat():[])].join(' ')).includes(q))
  const title=t('Help & support','Aide et assistance')
  const closeLabel=t('Close','Fermer')
  const field=<label className="guide-search"><Search size={17}/><input ref={input} type="search"
    aria-label={t('Search help','Rechercher dans l’aide')}
    placeholder={centre?t('Search the Verso guide','Rechercher dans le guide Verso'):t('Search the guide','Rechercher dans le guide')}
    value={query} onChange={e=>search(e.target.value)}/></label>
  const content=(guide:Guide)=><div className="guide-content">
    <p>{guide.advice}</p>
    {guide.action&&<button className="sb" onClick={guide.run}>{guide.action}<ArrowUpRight size={15}/></button>}
    {guide.more}
  </div>
  const launch = (!q || norm(tourTitle(fr)).includes(q)) && <button type="button" className="intro-open"
    aria-haspopup="dialog" onClick={()=>showTour(true)}><BookOpen size={16}/>{tourTitle(fr)}</button>
  const topics=<section className="guide-topics">
    {(q?results:quick).map(({icon:Icon,...g})=><details key={g.id+q} open={!!q}>
      <summary><ActionIcon icon={Icon} size={16}/>{g.title}<ChevronRight size={15}/></summary>
      {content({...g,icon:Icon})}
    </details>)}
    {q&&!results.length&&!launch&&<div className="ws-empty" role="status">
      <p>{t('No topics match this search.','Aucun résultat.')}</p>
      <button className="sb" onClick={()=>{search('');input.current?.focus()}}>{t('Show all topics','Afficher tous les sujets')}</button>
    </div>}
  </section>
  const support=<a href={'mailto:'+contact+'?subject=Verso'} title={contact}>{t('Contact support','Contacter l’assistance')} <ArrowUpRight size={15}/></a>
  if (tour) return <IntroTour fr={fr} close={()=>{showTour(false); if (!centre) close()}}/>
  if(!centre)return <Dialog title={title} closeLabel={closeLabel} close={close} width={490}>
    <div className="sv-help guide-quick">
      <div className="guide-label"><strong>{t('Find help','Trouver de l’aide')}</strong>
        <button onClick={expand}>{t('Help centre','Centre d’aide')} <ArrowRight size={15}/></button>
      </div>
      {field}{topics}{launch}
      <footer>{support}<button className="sb" onClick={close}>{closeLabel}</button></footer>
    </div>
  </Dialog>
  return <div className="sv-help guide-centre">
    <header><h1>{title}</h1><button className="sb" onClick={close}>{closeLabel}</button></header>
    <div className="guide-banner"><h2>{t('How can we','Comment vous')} <em>{t('help?','aider ?')}</em></h2>{field}</div>
    {launch}
    {q?topics:<div className="guide-cards">{cards.map(g=><button key={g.id} onClick={()=>select(g)}>
      <ActionIcon icon={g.icon} size={22}/><ArrowUpRight size={17}/><strong>{g.title}</strong><span>{g.hint}</span>
    </button>)}</div>}
    <footer>
      <button className="sb" onClick={()=>select(keyboard)}><Keyboard size={17}/>{keyboard.title}</button>
      <button onClick={()=>select(troubleshoot)}>{troubleshoot.title}<ArrowRight size={15}/></button>
    </footer>
    <details className="guide-about"><summary>{t('About Verso','À propos de Verso')}</summary>
      <p>Verso · {typeof __VERSO_BUILD__==='string'?__VERSO_BUILD__:'development'}</p>
      {support} · {contact}
      <details><summary>{t('Media compatibility','Compatibilité des médias')}</summary>
      <table><thead><tr><th>Import</th><th>{t('Preview / edit / export','Aperçu / édition / export')}</th></tr></thead>
      <tbody>{[
        ['PNG · JPEG · WebP',t('Place, crop, render. Original only with permission.','Placer, recadrer, rendre. Original sur autorisation.')],
        ['.versopack',t('Validated images, styles, WAV and compatible components. Fonts must be available.','Images, styles, WAV et composants validés. Polices requises.')],
        ['2D',t('Sampled parts, not live rig editing. Whiteboard: timed paths.','Éléments échantillonnés, sans modification du squelette. Tableau : tracés minutés.')],
        ['GLB · glTF',t('One embedded model per scene. Placement and clip playback. CPU proof only; WebGL 2 for full render.','Un modèle autonome par scène. Placement et lecture de clips. Épreuve CPU ; rendu complet avec WebGL 2.')],
        ['MP4 · WebM',t('Decoding depends on device. Timeline cuts and MP4 export on supported devices.','Décodage selon appareil. Montage et export MP4 sur appareils compatibles.')],
      ].map(([k,v])=><tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table></details>
    </details>
    {topic&&<Dialog title={topic.title} closeLabel={closeLabel} close={()=>select(undefined)} width={490}>
      {content(topic)}{topic.id==='trouble'&&support}
    </Dialog>}
  </div>
}

declare const __VERSO_BUILD__: string
