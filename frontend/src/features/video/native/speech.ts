import {speechStrength,type Stage} from '../stage3d/validateStage.ts'
import type {Pose} from '../premium/motion.ts'
import {bound,smooth} from '../stage3d/geometry.ts'
import {recordedArticulation} from '../stage3d/articulation.ts'

// The decoder blends neighbouring mouth poses on the scene clock. Random
// seeking, dragging a clip and rendering offline all sample the same gesture.
export function delivery(stage:Stage,t:number,duration:number,p:Pose){
  const from=stage.talkFrom??0,end=stage.talkUntil??duration
  const active=stage.speaker==='pip'||stage.speaker==='both'
  const track=stage.speechArticulation
  const mood=stage.pipMood
  const warmth=mood==='concerned'?0:mood==='happy'?.94:mood==='calm'?.13:.37
  const asymmetry=.16*Math.sin(t*2.22)+.07*Math.sin(t*4.2+.1)
  const emphasis=active?smooth(p.beat*1.4):0
  const smile=bound(warmth+.13*emphasis+.08*Math.sin(t*2.31))
  const base={emphasis,smile,asymmetry}
  const strength=speechStrength(stage)
  const mouth=(jaw:number,round:number,wide:number,teeth:number,seal:number)=>({
    ...base,jaw:jaw*strength,round:round*strength,wide:wide*strength,teeth:teeth*strength,seal:seal*strength})
  if(!active||t<from||t>=end||!track){
    return mouth(p.jaw,p.round,p.jaw*(1-p.round)*.5,.52*p.jaw,0)
  }
  const a=recordedArticulation(stage,'pip',t,duration,p.jaw,p.round)
  return a?mouth(a.jaw,a.round,a.wide,a.teeth,a.seal):
    mouth(p.jaw,p.round,p.jaw*(1-p.round)*.5,.52*p.jaw,0)
}
