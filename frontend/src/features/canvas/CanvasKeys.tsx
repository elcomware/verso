import {useState} from 'react'
import {IntroTour,tourTitle} from '../workspace/IntroTour'
import {Search,X,BookOpen,ChevronDown,ChevronRight} from 'lucide-react'
import {useModalFocus} from '../../ui/useModalFocus'

const groups=[
  {id:'design',title:['Design','Création'],rows:[
    ['Select','Sélectionner','V'],
    ['Pan the canvas','Déplacer le canevas','Space'],
    ['Insert text','Insérer du texte','T'],
    ['Duplicate selection','Dupliquer la sélection','Ctrl D'],
    ['Show or hide rulers','Afficher ou masquer les règles','Shift R'],
    ['Focus canvas','Plein écran','F'],
    ['Undo','Annuler','Ctrl Z'],
    ['Redo','Rétablir','Ctrl Shift Z'],
  ]},
  {id:'project',title:['Project and layers','Projet et calques'],rows:[
    ['Help & shortcuts','Aide et raccourcis','F1'],
    ['Find a tool','Trouver un outil','Ctrl /'],
    ['Save project','Enregistrer','Ctrl S'],
    ['Copy selection','Copier la sélection','Ctrl C'],
    ['Paste layers','Coller les calques','Ctrl V'],
    ['Group selection','Grouper la sélection','Ctrl G'],
    ['Ungroup','Dissocier','Ctrl Shift G'],
    ['Rename a focused layer','Renommer un calque ciblé','F2'],
    ['Nudge by one pixel','Déplacer d’un pixel','← ↑ ↓ →'],
    ['Nudge by ten pixels','Déplacer de dix pixels','Shift ← ↑ ↓ →'],
  ]},
  {id:'text',title:['Text editing','Édition du texte'],rows:[
    ['Finish editing text','Valider le texte','Ctrl Enter'],
    ['Cancel text editing','Annuler la saisie','Esc'],
    ['Bold text','Texte en gras','Ctrl B'],
    ['Italic text','Texte en italique','Ctrl I'],
    ['Underline text','Souligner le texte','Ctrl U'],
  ]},
  {id:'preview',title:['Preview','Aperçu'],rows:[
    ['First page in preview','Première page en aperçu','Home'],
    ['Last page in preview','Dernière page en aperçu','End'],
    ['Change preview page','Changer de page en aperçu','← →'],
  ]},
]
export function CanvasKeys({fr,close}:{fr:boolean;close:()=>void}){
  const [tour,showTour]=useState(false)
  return tour?<IntroTour fr={fr} close={close}/>:<KeysList fr={fr} close={close} launch={()=>showTour(true)}/>
}
function KeysList({fr,close,launch}:{fr:boolean;close:()=>void;launch:()=>void}){
  const dialog=useModalFocus()
  const [term,find]=useState('')
  const [expanded,setExpanded]=useState(['design'])
  const command=navigator.platform.startsWith('Mac')?'⌘':'Ctrl'
  const needle=term.trim().toLowerCase()
  const lang=fr?1:0
  const results=groups.map(group=>({...group,rows:group.rows.map(row=>[row[lang],row[2].replace('Ctrl',command)])
    .filter(pair=>[group.title[lang],...pair].join(' ').toLowerCase().includes(needle))})).filter(group=>group.rows.length)
  return <dialog ref={dialog} className="cv-keys" aria-label={fr?'Aide et raccourcis':'Help & shortcuts'} onCancel={close}>
    <header><strong>{fr?'Raccourcis clavier':'Keyboard shortcuts'}</strong>
      <button title={fr?'Fermer':'Close'} onClick={close}><X/></button></header>
    <label><Search/><input type="search" autoFocus placeholder={fr?'Trouver une commande':'Find a command'}
      aria-label={fr?'Trouver une commande':'Find a command'} value={term} onChange={e=>find(e.target.value)}/></label>
    <div className="cv-keys-groups">
      {results.map(group=>{
        const open=!!needle||expanded.includes(group.id)
        return <section key={group.id}>
          <button type="button" className="cv-key-group" aria-expanded={open} aria-controls={'cv-keys-'+group.id}
            onClick={()=>setExpanded(old=>old.includes(group.id)?old.filter(id=>id!==group.id):[...old,group.id])}>
            {open?<ChevronDown/>:<ChevronRight/>}<strong>{group.title[lang]}</strong>
            <small>{group.rows.length}</small>
          </button>
          {open&&<dl id={'cv-keys-'+group.id}>{group.rows.map(([name,keys])=><div key={name}><dt>{name}</dt>
            <dd>{keys.split(' ').map((k,i)=><kbd key={i}>{k}</kbd>)}</dd></div>)}</dl>}
        </section>
      })}
      {!results.length&&<p role="status">{fr?'Aucun résultat':'No matching shortcuts'}</p>}
    </div>
    <p>{fr?'Lors de la saisie, les commandes de texte ont priorité sur celles des calques.':
      'While typing, editing shortcuts apply to the text. Finish editing to use layer commands.'}</p>
    <footer><button type="button" aria-haspopup="dialog" onClick={launch}><BookOpen size={16}/>{tourTitle(fr)}</button>
      <button type="button" className="cv-keys-close" onClick={close}>{fr?'Fermer':'Close'}</button></footer>
  </dialog>
}
