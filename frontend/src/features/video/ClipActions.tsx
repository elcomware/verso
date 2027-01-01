import {BetweenVerticalStart, Copy, Crop, Gauge, Scissors, SlidersHorizontal, Trash2, Undo2, Redo2, Volume2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import './clipActions.css'

type Props={
  fr:boolean;footage:boolean;busy:boolean;atLimit:boolean;lastBlank:boolean
  split:()=>void;inspect:(part:'crop'|'speed'|'sound')=>void
  audio:()=>void;copy:()=>void;remove:()=>void
}

// A still has duration but no playback speed or source audio.
export function ClipActions({fr,footage,busy,atLimit,lastBlank,split,inspect,audio,copy,remove}:Props){
  const policy=usePolicy()
  const buttons=[
    ['Split','Scinder',Scissors,'video.split',split,atLimit],
    ...(footage?[
      ['Crop','Cadrer',Crop,'video.crop',()=>inspect('crop'),false],
      ['Speed','Vitesse',Gauge,'video.speed',()=>inspect('speed'),false],
    ] as const:[]),
    ['Audio','Son',Volume2,footage?'audio.clip':'video.audio',footage?()=>inspect('sound'):audio,false],
    ['Copy','Copier',Copy,'video.duplicate',copy,atLimit],
    ['Delete','Retirer',Trash2,'video.delete',remove,lastBlank],
  ] as const
  return <nav className="vm-clip-actions" aria-label={fr?'Modifier le clip':'Edit clip'}>
    {buttons.map(([en,french,Icon,key,action,disabled])=>
      <button type="button" key={key} data-access={key} disabled={busy||disabled} onClick={()=>{
        if(policy.requireAccess(key))action()
      }}>
        <Icon size={18} strokeWidth={1.75} aria-hidden/>{fr?french:en}
      </button>)}
  </nav>
}

// Audio edits use the selected real track instead of changing the picture.
// The common compact bottom rail has the same touch targets as clip actions.
export function AudioActions({fr,busy,hasSource,canUndo,canRedo,split,range,mixer,undo,redo,remove}:{
  fr:boolean;busy:boolean;hasSource:boolean;canUndo:boolean;canRedo:boolean
  split:()=>void;range:()=>void;mixer:()=>void;undo:()=>void;redo:()=>void;remove:()=>void
}) {
  const policy=usePolicy()
  const buttons=[
    ['Split','Scinder','Split selected audio','Scinder le son sélectionné',Scissors,'audio.split',split,!hasSource],
    ['Range','Plage','Select audio range','Choisir une plage audio',BetweenVerticalStart,'audio.cut',range,!hasSource],
    ['Mix','Mixage','Open audio mixer','Ouvrir le mixage audio',SlidersHorizontal,'video.audio',mixer,!hasSource],
    ['Undo','Annuler','Undo selected audio edit','Annuler le montage audio',Undo2,undefined,undo,!canUndo],
    ['Redo','Rétablir','Redo selected audio edit','Rétablir le montage audio',Redo2,undefined,redo,!canRedo],
    ['Remove','Retirer','Remove selected audio','Retirer le son sélectionné',Trash2,'audio.remove',remove,false],
  ] as const
  return <nav className="vm-clip-actions vm-audio-actions" aria-label={fr?'Modifier la piste audio':'Edit audio track'}>
    {buttons.map(([en,french,label,labelFr,Icon,key,action,disabled])=>
      <button type="button" key={en} aria-label={fr?labelFr:label} title={fr?labelFr:label}
        data-access={key} disabled={busy||disabled} onClick={()=>{if(!key||policy.requireAccess(key))action()}}>
        <Icon size={18} strokeWidth={1.75} aria-hidden/>{fr?french:en}
      </button>)}
  </nav>
}
