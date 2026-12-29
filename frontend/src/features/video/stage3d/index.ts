import type {Stage} from './validateStage'
import {camera,cos,rand,sin,smooth,World,type V} from './geometry'
import {actor,actorPosition} from './rig'
import {beaconPower,coast,gearPosition,room} from './sets'
import {sky,finish} from './sky'
import {renderMeshes} from './renderer'
export type {Action,Stage} from './validateStage'
export {validStage} from './validateStage'

function shot(stage:Stage,t:number,d:number,aspect:number){
  const view=stage.camera??'pair',move=stage.move??'still',pan=smooth(t/d)-.5
  const seed=stage.seed??0,variation=seed?(rand(seed)-.5):0
  const exterior=stage.setting==='coast'
  let focus:V=[0,1.31,0],distance=4.68,yaw=variation*.26,elevation=.102,zoom=1.34
  if(exterior){
    focus=[0,4.54,0];distance=15.9;zoom=1.28
    elevation=view==='aerial'?.221:.099
    yaw=.19+variation*.85
    if(view==='lantern'){focus=[0,7.382,0];distance=6.481}
    if(view==='wide'||view==='aerial')distance=19.61
  }else if(view==='pip'||view==='nori'){
    const {x,z}=actorPosition(view,stage[view]??'idle',t,d)
    focus=[x,view==='pip'?1.48:1.85,z+.033]
    yaw+=(view==='pip'?1:-1)*.364
    distance=2.65;zoom=1.47;elevation=.039
  }else if(view==='wide'){
    focus=[0,1.497,0];distance=6.34;elevation=.13
  }else if(view==='aerial'){
    distance=6.3;zoom=1.265;elevation=.514;yaw=.24;focus=[0,1.074,0]
  }else if(view==='gears'){
    focus=gearPosition(stage,t,d);distance=1.943;zoom=1.216;elevation=.123
  }else if(view==='lantern'){
    focus=[0,stage.setting==='lantern'?2.318:2.151,-.944];distance=2.89;zoom=1.29;elevation=-.049
  }
  if(move==='orbit')yaw+=pan*(exterior?1.23:.592)
  if(move==='dolly')distance*=1.062-.239*pan
  if(move==='pull')distance*=1.111+.298*pan
  if(move==='track'){focus[0]+=distance*pan*.074;yaw+=pan*.238}
  const wide=exterior||view==='wide'||view==='pair'||view==='aerial'
  zoom*=Math.min(1,aspect/(wide?1.271:.98))
  const radius=distance*cos(elevation)
  const eye:V=[focus[0]+radius*sin(yaw),focus[1]+distance*sin(elevation),focus[2]+radius*cos(yaw)]
  return camera(eye,focus,zoom)
}

// All poses and physical events are a pure function of scene time. Seeking,
// scrubbing, previewing and exporting therefore use the same shot.
export function renderStage(ctx:CanvasRenderingContext2D,w:number,h:number,stage:Stage,time:number,duration:number,detail=1){
  if(!(w>0&&h>0))return
  const d=Math.max(.001,duration),t=Math.max(0,Math.min(d,time)),c=shot(stage,t,d,w/h)
  const world=new World(c,w/h,h*detail),power=beaconPower(stage,t,d)
  if(stage.setting==='coast')coast(world,stage,t,power)
  else {
    room(world,stage,t,d,power)
    actor(world,stage,'pip',t,d)
    actor(world,stage,'nori',t,d)
  }
  ctx.save()
  ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
  const lights=sky(ctx,w,h,stage,t,c,power)
  // Reduce only the mesh pass. The sky, lighting effects and all editor
  // text stay at monitor resolution without another intermediate canvas.
  renderMeshes(ctx,w,h,c,world,lights,detail)
  finish(ctx,w,h,stage,t,c,world,lights)
  ctx.restore()
}
