import { FilePenLine, FolderOpen, Upload } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { FileLocationHelp } from '../../ui/FileLocationHelp'
import './projectFileMenu.css'

export function ProjectFileMenu({fr,close,openFile,importProject,importDocument}:{
  fr:boolean
  close:()=>void
  openFile:()=>void
  importProject:()=>void
  importDocument?:()=>void
}){
  const t=(en:string,french:string)=>fr?french:en
  // Preserve native chooser activation: close and invoke the original handler
  // during the same button click, rather than in an asynchronous effect.
  const choose=(action:()=>void)=>{close();action()}
  const actions=[
    {icon:FolderOpen,key:'open',label:t('Open .verso / install .versopack','Ouvrir .verso / installer .versopack'),
      note:t('Review a file before opening a project or installing a pack.','Vérifiez un fichier avant d’ouvrir un projet ou d’installer un pack.'),action:openFile},
    {icon:Upload,key:'copy',label:t('Import project','Importer un projet'),
      note:t('Import a .verso file as a separate editable copy.','Importez un fichier .verso comme copie modifiable séparée.'),action:importProject},
    ...(importDocument?[{icon:FilePenLine,key:'document',label:t('Import document','Importer un document'),
      note:t('Review a document and choose an available writing format.','Vérifiez un document et choisissez un format de rédaction disponible.'),action:importDocument}]:[]),
  ]
  return <Dialog title={t('Import or open files','Importer ou ouvrir un fichier')} width={480}
    close={close} onEscape={close} closeLabel={t('Close','Fermer')}>
    <div className="project-file-menu">
      {actions.map(({icon:Icon,key,label,note,action})=><button type="button" key={key} className="sb"
        aria-label={label} aria-describedby={'project-file-note-'+key} onClick={()=>choose(action)}>
        <Icon size={20} aria-hidden="true"/>
        <span><strong>{label}</strong><small id={'project-file-note-'+key}>{note}</small></span>
      </button>)}
      <FileLocationHelp fr={fr}/>
    </div>
  </Dialog>
}
