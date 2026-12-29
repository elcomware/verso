import {finishOf,type Character} from '../characters/parts'
import type {Stage} from '../stage3d/validateStage'
import {point,project,smooth,World,type Lights,type V} from '../stage3d/geometry'
import {renderMeshes} from '../stage3d/renderer'
import {performanceAt} from './pose'
import {bodyCamera} from './framing'
import {sole,shoeDepth} from './sole'
import {dress} from './clothes'
import {head} from './face'

// Independent of presentation artwork. The same body drives the gallery,
// the stage, timeline seeks and export, including in an offline project.
export function renderBody(ctx:CanvasRenderingContext2D,w:number,h:number,stage:Stage,actor:Character,time:number,duration:number,portrait=false,detail=1,cpuPreview=false,room?:HTMLImageElement){
  const {pose,expression}=performanceAt(stage,time,duration)
  const finish=finishOf(actor.look),ink=finish==='ink'
  const skin=({deep:0x81422c,warm:0xb96a46,light:0xf0ae83})[actor.skin]
  const {cam,focus,size,depth:downLane}=bodyCamera(stage,pose,time,duration,w/h,portrait)
  const world=new World(cam,w/h,h*detail)
  world.matte=true
  const lights:Lights={sun:[1.05,.984,.902],sky:[.886,.934,1.06],lamp:[1.3,2.1,2.7],power:1.15,mist:[.93,.82,.75],finish}
  ctx.save()
  ctx.clearRect(0,0,w,h)
  if(!portrait){
    const wall=ctx.createLinearGradient(0,0,0,h)
    wall.addColorStop(0,ink?'#d9ba9b':'#90a4a9')
    wall.addColorStop(.72,ink?'#f8eada':'#e1edec')
    wall.addColorStop(1,ink?'#c9a587':'#8c989c')
    ctx.fillStyle=wall;ctx.fillRect(0,0,w,h)
    if(room)drawRoom(ctx,room,w,h,focus,size,downLane)
    // The penumbra broadens towards the head. Each shoe casts a
    // sharper shadow at foot contact.
    const fx=pose.pelvis.p
    const shadow=(p:V,r:number,softness:number,alpha:number)=>{
      const {x,y,f}=project(cam,w,h,[p[0]+p[1]*.63,0,p[2]+p[1]*.23])
      ctx.save()
      ctx.translate(x,y);ctx.scale(r*f,r*f*softness)
      const fade=ctx.createRadialGradient(0,0,.01,0,0,1)
      fade.addColorStop(0,'rgba(25,11,12,'+alpha+')');fade.addColorStop(1,'rgba(20,9,12,0)')
      ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    shadow([fx[0],0,fx[2]],.65,.205,.22)
    if(room){
      shadow(fx,.83,.222,.23)
      shadow(pose.head.p,.54,.24,.11)
      for(const {knee} of pose.legs)shadow(knee,.42,.27,.18)
    }
    // Shadow each section from its actual distance to the floor.
    // A rising heel no longer pulls the contact shadow away from the toe.
    const depth=shoeDepth(actor.model==='maya')
    for(const {shoe} of pose.legs){
      const ground=(z:number)=>point(shoe,[0,-sole.height,depth*z])
      const middle=ground(sole.centre)
      shadow(middle,.32,.21,.36/(1+middle[1]*22))
      for(const offset of [-.9,-.32,.32,.9]){
        const contact=ground(sole.centre+sole.radius*offset)
        shadow(contact,.104+contact[1],.18,.63/(1+contact[1]*64))
      }
    }
  }
  dress(world,pose,actor,skin)
  const mood=stage.pipMood
  if(mood==='concerned'){expression.brow+=2.65;expression.asymmetry-=.42}
  if(mood==='calm')expression.brow*=.53
  if(mood==='happy')expression.brow+=1.3
  head(world,pose.head,actor,expression,skin)
  renderMeshes(ctx,w,h,cam,world,lights,detail,cpuPreview)
  ctx.restore()
}

// The décor is painted separately from the actor. Cache a small set of
// focus distances per room so playback doesn't run a blur on every frame.
const focusPlanes=new WeakMap<HTMLImageElement,Map<number,HTMLCanvasElement>>()
function backdrop(room:HTMLImageElement,level:number){
  if(!level)return room
  const planes=focusPlanes.get(room)??new Map<number,HTMLCanvasElement>()
  if(!focusPlanes.has(room))focusPlanes.set(room,planes)
  const cached=planes.get(level)
  if(cached)return cached
  const layer=document.createElement('canvas')
  layer.width=1280;layer.height=Math.round(1280*room.height/room.width)
  const ctx=layer.getContext('2d')!
  ctx.filter='blur('+(level===1?1.85:4.25)+'px)'
  ctx.drawImage(room,-10,-10,layer.width+20,layer.height+20)
  planes.set(level,layer)
  return layer
}
function drawRoom(ctx:CanvasRenderingContext2D,room:HTMLImageElement,w:number,h:number,focus:V,size:number,downLane:boolean){
  const factor=Math.max(w/room.width,h/room.height)
  const tight=smooth((2.17-size)/1.55)
  const zoom=1.14+tight*.64
  const W=room.width*factor*zoom,H=room.height*factor*zoom
  const x=(w-W)*.5-focus[0]*(W-w)*.255
  // In both sets the wall meets the floor three quarters down the artwork.
  // Keep the floor visible at the far end, even on ultrawide canvases.
  const y=downLane?Math.max(h-H,.715*h-.75*H):(h-H)*(.565-.22*tight)
  const blur=.39+1.61*tight,index=Math.floor(blur)
  ctx.drawImage(backdrop(room,index),x,y,W,H)
  if(blur>index){
    ctx.globalAlpha=blur-index
    ctx.drawImage(backdrop(room,index+1),x,y,W,H)
    ctx.globalAlpha=1
  }
  const shadow=ctx.createRadialGradient(.5*w,.39*h,.08*h,.5*w,.49*h,.64*Math.max(w,h))
  shadow.addColorStop(0,'#44211c00');shadow.addColorStop(1,'#1a0f164c')
  ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h)
}
