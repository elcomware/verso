import {useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, BookOpen, FolderOpen, LayoutTemplate, Save, Type} from 'lucide-react'
import {Dialog} from '../../ui/UI'
import {useNarrowTools} from '../editor/useNarrowTools'
import {useLayoutValue} from '../editor/workspaceLayout'
import './introTour.css'

// Tour progress and dismissal are private to this workspace, independent of project history.
const steps = [
  {
    icon: LayoutTemplate,
    phone: {
      en: 'Tap a poster on Home to open an editable copy. To start with a blank poster, tap Create, then Poster and Blank poster.',
      fr: 'Sur l’accueil, touchez une affiche pour ouvrir une copie modifiable. Pour commencer une affiche vierge, touchez Créer, puis Affiche et Affiche vierge.',
    },
    en: ['Choose a starting point', 'On Home, choose a poster in Start with a project. It opens an editable copy. For a blank page, choose New content, then Poster and Blank poster.'],
    fr: ['Choisir un point de départ', 'Sur l’accueil, choisissez une affiche dans Commencer un projet. Une copie modifiable s’ouvre. Pour une page vierge, choisissez Nouveau contenu, puis Affiche et Affiche vierge.'],
  },
  {
    icon: Type,
    phone: {
      en: 'Tap the headline to open its settings. Use Selected text to change the words. Tap Done to return to your poster.',
      fr: 'Touchez le titre pour ouvrir ses propriétés. Modifiez le champ Texte sélectionné. Touchez Terminé pour revenir à l’affiche.',
    },
    en: ['Make the words yours', 'Double-click the headline to replace it. On a blank poster, choose Text and type your title. Press Ctrl + Enter to finish. Open Help & shortcuts with F1 to come back here.'],
    fr: ['Personnaliser le texte', 'Double-cliquez sur le titre pour le remplacer. Sur une affiche vierge, choisissez Texte et saisissez le titre. Validez avec Ctrl + Entrée. Appuyez sur F1 pour retrouver cette visite dans Aide et raccourcis.'],
  },
  {
    icon: Save,
    en: ['Save a private draft', 'Use Save project at the top of the editor. Wait for the save confirmation before closing Verso. Saving a draft does not publish it or send it to anyone.'],
    fr: ['Enregistrer un brouillon', 'Choisissez Enregistrer le projet en haut de l’éditeur. Attendez la confirmation avant de fermer Verso. L’enregistrement d’un brouillon ne le publie pas et ne l’envoie à personne.'],
  },
  {
    icon: FolderOpen,
    en: ['Return to your work', 'Choose Return to workspace in the top corner. Open the same design from Recent projects on Home. Choose Export in the editor to make a PNG image to share.'],
    fr: ['Retrouver votre travail', 'Choisissez Retour à l’espace de travail en haut de l’éditeur. Rouvrez le projet dans Projets récents sur l’accueil. Choisissez Exporter dans l’éditeur pour obtenir une image PNG à partager.'],
  },
]
function restore(raw:string) {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 && n <= steps.length ? n : 0
}
const useProgress = () => useLayoutValue('intro-tour',restore)
const useDismissed = () => useLayoutValue('intro-dismissed', value=>value==='true')
export function tourTitle(fr:boolean) {
  return fr ? 'Visite guidée' : 'Introductory tour'
}

export function IntroTour({fr, close, start}:{fr:boolean; close:()=>void; start?:()=>void}) {
  const [progress, save] = useProgress()
  const [,dismiss] = useDismissed()
  const phone = useNarrowTools()==='phone'
  const [index, move] = useState(Math.max(0,progress-1))
  const next = useRef<HTMLButtonElement>(null)
  const last = index === steps.length-1
  const step = steps[index]
  const [title, body] = fr ? step.fr : step.en
  function leave(finished:boolean) {
    save(finished ? 0 : index+1)
    if (finished) dismiss(true)
    close()
  }
  return <Dialog title={tourTitle(fr)} close={()=>leave(false)}
    closeLabel={fr?'Fermer la visite':'Close tour'} width={440}>
    <section lang={fr?'fr':'en'} className="intro-tour">
      <div role="status" aria-atomic="true">
        <div className="intro-count"><step.icon size={21} aria-hidden/>
          {fr ? 'Étape' : 'Step'} {index+1} {fr ? 'sur' : 'of'} {steps.length}
        </div>
        <h3>{title}</h3>
        <p>{phone && step.phone ? step.phone[fr?'fr':'en'] : body}</p>
      </div>
      <div className="intro-actions">
        {start && index===0 && <button type="button" className="sb" onClick={()=>{leave(false);start()}}>
          {fr ? 'Choisir un modèle' : 'Choose a starter'}
        </button>}
        {index>0 && <button type="button" className="sb" onClick={()=>{if(index===1)next.current?.focus();move(index-1)}}>
          <ArrowLeft size={15}/>{fr ? 'Retour' : 'Back'}
        </button>}
        <button type="button" ref={next} className="sb dark" onClick={()=>last?leave(true):move(index+1)}>
          {last ? (fr ? 'Terminer' : 'Finish') : (fr ? 'Suivant' : 'Next')}
          {!last && <ArrowRight size={15}/>}
        </button>
      </div>
    </section>
  </Dialog>
}

export function IntroOffer({fr, start, skip}:{fr:boolean; start:()=>void; skip:()=>void}) {
  const [progress] = useProgress()
  const [dismissed,dismiss] = useDismissed()
  const [active,show] = useState(false)
  if (dismissed) return null
  return <div className="intro-offer">
    <button type="button" aria-haspopup="dialog" onClick={()=>show(true)}>
      <BookOpen size={17}/>{progress ? (fr?'Reprendre la visite':'Resume tour') : tourTitle(fr)}
      <ArrowRight size={15}/>
    </button>
    <button type="button" onClick={()=>{
      dismiss(true)
      skip()
    }}>{fr?'Ignorer':'Skip tour'}</button>
    {active && <IntroTour fr={fr} close={()=>show(false)} start={start}/>}
  </div>
}
