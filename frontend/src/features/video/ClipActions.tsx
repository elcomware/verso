import {Copy, Crop, Gauge, Scissors, Trash2, Volume2} from 'lucide-react'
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
