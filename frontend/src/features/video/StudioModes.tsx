import { Box, Clapperboard, PenLine, Shapes, User, Users, Bot, ArrowRight } from 'lucide-react'
import {StageIcon} from '../../ui/StageIcon'
import { VideoDevice } from './performance/VideoDevice'
import type { VideoMode } from './performance/check'
import { modeFeatures, modeAccess, studioStarters } from './modePolicy'
import type { Stage } from './stage3d/validateStage'
import './studioModes.css'

export const modes=[
  ['edit',Clapperboard,'Edit','Montage','Edit','Montage'],
  ['doodle',PenLine,'Doodle','Dessin','Doodle','Dessin'],
  ['animate',Shapes,'2D animation','Animation 2D','2D','2D'],
  ['3d',Box,'3D studio','Studio 3D','3D','3D'],
] as const

export function StudioModes({fr,mode,select,device,rail=false}:{
  fr:boolean;mode:VideoMode;select:(m:VideoMode)=>void;device:Parameters<typeof VideoDevice>[0]['device'];rail?:boolean
}){
  return <div className="vm-band" data-rail={rail||undefined}>
    <div className="vm-modes" role="group" aria-label={fr?'Mode vidéo':'Video mode'}>
      {modes.map(([key,Icon,en,frName,short,frShort])=>
        <button key={key} type="button" data-access={modeAccess[key]} data-mode={key}
          aria-label={fr?frName:en} title={modeFeatures[key][fr?1:0]} aria-description={modeFeatures[key][fr?1:0]} aria-pressed={mode===key} onClick={()=>select(key)}>
          {rail?<StageIcon kind={key==='edit'?'video':key==='doodle'?'doodle':key==='animate'?'animate2d':'3d'}/>:<Icon aria-hidden/>}<span>{fr?frName:en}</span><small>{fr?frShort:short}</small>
        </button>)}
    </div>
    {!rail&&<VideoDevice device={device} fr={fr}/>}
  </div>
}

export function StageStart({fr,insert,blank}:{
  fr:boolean;insert:(stage:Stage)=>void;blank:boolean
}){
  return <div className="vm-start">
    <strong>{fr?'Choisir une scène':'Choose a scene'}</strong>
    {!blank&&<p>{fr?'La nouvelle scène sera ajoutée après la scène actuelle.':'Your new scene will follow the current one.'}</p>}
    {([['presenter',User,'Solo presenter','Présentation solo'],['pair',Users,'Two characters','Deux personnages'],
      ['workshop',Bot,'Robot workshop','Atelier des robots']] as const).map(([key,Icon,en,label])=>
        <button type="button" key={key} data-access={blank?'video.stage':'video.new'}
          onClick={()=>insert({...studioStarters[key]})}><Icon/>{fr?label:en}<ArrowRight/></button>)}
  </div>
}
