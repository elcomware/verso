import { useState } from 'react'
import { ArrowUpRight, CalendarDays, ChevronDown, FilePenLine, Film, FolderClosed,
  Images, Keyboard, LayoutTemplate, Search, Settings2, Trash2, type LucideIcon } from 'lucide-react'
import type { Nav } from '../../app/types'
import type { Modes } from '../creation/CreationModes'
import { usePolicy } from '../../app/Policy'

type Guide = [LucideIcon, string, string, string, () => void]
export function WorkspaceHelp({go, build, images, modes, schedule, fr}:{
  go:Nav; build:()=>void; images:()=>void; modes:Modes; schedule:boolean; fr:boolean
}) {
  const [query, search] = useState('')
  const t=(en:string,french:string)=>fr?french:en
  const guides:Guide[]=[
    [FilePenLine,t('Start with text','Commencer par un texte'),
      t('In New content, choose Blank post to start in Write. Paste one idea per line in Build from text to turn a draft into an editable carousel.',
        'Dans Nouveau contenu, choisissez Publication vierge pour rédiger. Collez une idée par ligne dans À partir du texte pour créer un carrousel modifiable.'),
      t('Create a carousel','Créer un carrousel'),build],
    [LayoutTemplate,t('Choose a format','Choisir un format'),
      t('Start with a template or a blank page. Available formats include ','Choisissez un modèle ou une page vierge. Formats disponibles ')+modes.map(m=>m[fr?3:1]).join(', ')+'.',
      t('Browse templates','Parcourir les modèles'),()=>go('create')],
    [FolderClosed,t('Work on the canvas','Travailler sur le canevas'),
      t('Select a layer on the left and adjust its properties on the right. Double-click text to edit it. Use Graphics for charts and diagrams. Press Ctrl + / to find a tool or a setting for the selected layer. Drag the grip above Write to move the tools. Press Home on the grip to dock them.',
        'Sélectionnez un calque à gauche et réglez ses propriétés à droite. Double-cliquez sur le texte pour le modifier. Utilisez Graphiques pour les diagrammes. Ctrl + / recherche les outils et les réglages du calque. Faites glisser la poignée de la barre pour la déplacer. La touche Début sur la poignée rétablit sa position.'),
      t('Open my projects','Ouvrir mes projets'),()=>go('projects')],
    [Images,t('Find and use photos','Trouver des photos'),
      t('Open Media library and choose Find media. Review the licence and credit before publishing. For local photos, open Media library and choose On device. To soften photo edges, select Feather and drag across the image.',
        'Dans la médiathèque, choisissez Rechercher des médias. Vérifiez les droits et les crédits avant de publier. Les fichiers locaux sont dans la médiathèque.'),
      t('Find free images','Trouver des images gratuites'),images],
    [Trash2,t('Recover a project','Restaurer un projet'),
      t('In My projects, open the menu next to a saved project and choose Move to Trash. Restore returns the saved work on this device. Scheduled releases stay in the queue.',
        'Dans Mes projets, ouvrez le menu du projet et choisissez Placer dans la corbeille. Restaurer rétablit le projet sur cet appareil. Les publications programmées restent dans la file.'),
      t('Open Trash','Ouvrir la corbeille'),()=>go('trash')],
    [Settings2,t('Manage your workspace','Gérer votre espace'),
      t('Use the profile at the bottom of the sidebar for account settings. Choose the workspace name to switch organisations or check storage. Adjust your theme, language and time zone in Preferences.',
        'Ouvrez le profil en bas du menu pour gérer le compte. Sélectionnez votre espace pour changer d’organisation. Réglez le thème, la langue et le fuseau horaire dans les préférences.'),
      t('Open settings','Ouvrir les paramètres'),()=>go('settings')],
  ]
  if(usePolicy().enabled('video')) guides.splice(3,0,[Film,t('Edit a video','Monter une vidéo'),
    t('Choose Blank video to open Video. Import footage or animate layers from Design. Add a clip, trim it in Cut and choose Text for timed captions. Use Export to save the movie.',
      'Choisissez Vidéo vierge. Importez un fichier ou animez des calques de votre création. Coupez le plan et ajoutez des sous-titres depuis Texte. Exportez le film.'),
    t('Browse videos','Voir les vidéos'),()=>go('videos')])
  if(schedule) guides.splice(4,0,[CalendarDays,t('Preview and schedule a release','Préparer une publication'),
    t('In Publish, choose a destination and write the accompanying caption. Check the post preview before queuing it. Review releases on Home. For a local reminder, keep Verso open and publish the file yourself.',
      'Dans Publier, choisissez la destination et rédigez la légende. Vérifiez l’aperçu avant la programmation. Consultez le calendrier depuis l’accueil. Un rappel local nécessite une publication manuelle.'),
    t('View releases','Afficher le calendrier'),()=>go('home')])
  const norm=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase()
  const results=guides.filter(([,title,text,action])=>norm(title+' '+text+' '+action).includes(norm(query.trim())))
  const keys=[[t('Search Verso','Rechercher dans Verso'),'Ctrl K'],[t('Find an editor tool','Trouver un outil'),'Ctrl /'],
    [t('Save project','Enregistrer'),'Ctrl S'],[t('Undo','Annuler'),'Ctrl Z'],[t('Redo','Rétablir'),'Ctrl Shift Z']]
  return <div className="sv-help">
    <header><h1>{t('Help & support','Aide et assistance')}</h1>
      <label className="sfield"><Search size={17}/><input type="search" aria-label={t('Search help','Rechercher dans l’aide')}
        placeholder={t('Search help','Rechercher dans l’aide')} value={query} onChange={e=>search(e.target.value)}/></label>
    </header>
    <div className="sv-help-columns">
      <section>
        {results.map(([Icon,title,text,action,run],i)=><details key={title+query} open={!!query||i===0}>
          <summary><Icon/><strong>{title}</strong><ChevronDown/></summary>
          <p>{text}</p>
          <button className="sb" type="button" onClick={run}>{action}<ArrowUpRight/></button>
        </details>)}
        {!results.length&&<div className="ws-empty" role="status">
          <p>{t('No topics match this search.','Aucun résultat.')}</p>
          <button type="button" className="sb" onClick={()=>search('')}>{t('Show all topics','Afficher tous les sujets')}</button>
        </div>}
      </section>
      <aside><h2><Keyboard/>{t('Keyboard shortcuts','Raccourcis clavier')}</h2>
        <dl>{keys.map(([name,chord])=><div key={name}><dt>{name}</dt><dd>
          {chord.split(' ').map(key=><kbd key={key}>{key==='Ctrl'&&navigator.platform.startsWith('Mac')?'⌘':key}</kbd>)}
        </dd></div>)}</dl>
      <h2>{t('About Verso','À propos de Verso')}</h2>
      <p>Verso · {typeof __VERSO_BUILD__==='string'?__VERSO_BUILD__:'development'}</p>
      <details><summary>{t('Media compatibility','Compatibilité des médias')}</summary>
      <p>{t('Media library → Assets / Packs. Standard files use their own editor controls.','Médiathèque → Ressources / Packs. Utilisez les commandes de chaque éditeur pour les fichiers standard.')}</p>
      <table><thead><tr><th>Import</th><th>{t('Preview / edit / export','Aperçu / édition / export')}</th></tr></thead>
      <tbody>{[
        ['PNG · JPEG · WebP',t('Place, crop, render. Original only with permission.','Placer, recadrer, rendre. Original sur autorisation.')],
        ['.versopack',t('Validated images, styles, WAV and compatible components. Fonts must be available.','Images, styles, WAV et composants validés. Polices requises.')],
        ['2D',t('Sampled parts, not live rig editing. Whiteboard: timed paths.','Éléments échantillonnés, sans modification du squelette. Tableau : tracés minutés.')],
        ['GLB · glTF',t('One embedded model per scene. Placement and clip playback. CPU proof only; WebGL 2 for full render.','Un modèle autonome par scène. Placement et lecture de clips. Épreuve CPU ; rendu complet avec WebGL 2.')],
        ['MP4 · WebM',t('Decoding depends on device. Timeline cuts and MP4 export on supported devices.','Décodage selon appareil. Montage et export MP4 sur appareils compatibles.')],
      ].map(([k,v])=><tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table></details>
      </aside>
    </div>
  </div>
}

declare const __VERSO_BUILD__: string
