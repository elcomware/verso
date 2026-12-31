import {useState} from 'react'
import {IntroTour,tourTitle} from '../workspace/IntroTour'
import {Search,X,BookOpen} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'

const commands=[
  ['Help & shortcuts','Aide et raccourcis','F1'],
  ['Find a tool','Trouver un outil','Ctrl /'],
  ['Save project','Enregistrer','Ctrl S'],
  ['Undo','Annuler','Ctrl Z'],
  ['Redo','Rétablir','Ctrl Shift Z'],
  ['Duplicate selection','Dupliquer la sélection','Ctrl D'],
  ['Copy selection','Copier la sélection','Ctrl C'],
  ['Paste layers','Coller les calques','Ctrl V'],
  ['Group selection','Grouper la sélection','Ctrl G'],
  ['Ungroup','Dissocier','Ctrl Shift G'],
  ['Rename a focused layer','Renommer un calque ciblé','F2'],
  ['Nudge by one pixel','Déplacer d’un pixel','← ↑ ↓ →'],
  ['Nudge by ten pixels','Déplacer de dix pixels','Shift ← ↑ ↓ →'],
  ['Finish editing text','Valider le texte','Ctrl Enter'],
  ['Cancel text editing','Annuler la saisie','Esc'],
  ['Bold text','Texte en gras','Ctrl B'],
  ['Italic text','Texte en italique','Ctrl I'],
  ['Underline text','Souligner le texte','Ctrl U'],
  ['First page in preview','Première page en aperçu','Home'],
  ['Last page in preview','Dernière page en aperçu','End'],
  ['Change preview page','Changer de page en aperçu','← →']
]
export function CanvasKeys({fr,close}:{fr:boolean;close:()=>void}){
  const [tour,showTour]=useState(false)
  return tour?<IntroTour fr={fr} close={close}/>:<KeysList fr={fr} close={close} launch={()=>showTour(true)}/>
}
function KeysList({fr,close,launch}:{fr:boolean;close:()=>void;launch:()=>void}){
  const dialog=useModalFocus()
  const [term,find]=useState('')
  const command=navigator.platform.startsWith('Mac')?'⌘':'Ctrl'
  const results=commands.map(row=>[row[fr?1:0],row[2].replace('Ctrl',command)])
    .filter(pair=>pair.join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  return <dialog ref={dialog} className="cv-keys" aria-label={fr?'Aide et raccourcis':'Help & shortcuts'} onCancel={close}>
    <header><strong>{fr?'Raccourcis clavier':'Keyboard shortcuts'}</strong>
      <button title={fr?'Fermer':'Close'} onClick={close}><X/></button></header>
    <label><Search/><input type="search" autoFocus placeholder={fr?'Trouver une commande':'Find a command'}
      aria-label={fr?'Trouver une commande':'Find a command'} value={term} onChange={e=>find(e.target.value)}/></label>
    <p>{fr?'Lors de la saisie, les commandes de texte ont priorité sur celles des calques.':
      'While typing, editing shortcuts apply to the text. Finish editing to use layer commands.'}</p>
    <button type="button" className="intro-open" aria-haspopup="dialog" onClick={launch}>
      <BookOpen size={16}/>{tourTitle(fr)}
    </button>
    <dl>{results.map(([name,keys])=><div key={name}><dt>{name}</dt>
      <dd>{keys.split(' ').map(k=><kbd key={k}>{k}</kbd>)}</dd></div>)}
      {!results.length&&<div role="status">{fr?'Aucun résultat':'No matching shortcuts'}</div>}
    </dl>
  </dialog>
}
