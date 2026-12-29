import type {Character} from '../characters/parts'
import type {Stage} from '../stage3d/validateStage'
import {camera,project,smooth,World,type Lights,type V} from '../stage3d/geometry'
import {renderMeshes} from '../stage3d/renderer'
import {performanceAt} from './pose'
import {dress} from './clothes'
import {head} from './face'

// Independent of presentation artwork. The same body drives the gallery,
// the stage, timeline seeks and export, including in an offline project.
export function renderBody(ctx:CanvasRenderingContext2D,w:number,h:number,stage:Stage,actor:Character,time:number,duration:number,portrait=false,detail=1,cpuPreview=false){
  const {pose,expression}=performanceAt(stage,time,duration)
  const ada=actor.look.edition==='ada'
  const skin=({deep:0x81422c,warm:0xb96a46,light:0xf0ae83})[actor.skin]
  const frame=stage.camera,close=frame==='pip',wide=frame==='wide'
  const progress=smooth(time/Math.max(duration,.001)),push=stage.move==='dolly'?progress:stage.move==='pull'?1-progress:.5
  // A wide pull starts on the speaker, then reveals the entire stride
  // without a cut or a second performance.
  const opening=wide&&!portrait&&stage.move==='pull'&&stage.pip==='walk'
    ?1-smooth((time/Math.max(.001,Math.min(duration,9))-.066)/.191):0
  const track=wide&&!portrait&&w/h>1.25?.48+.52*opening:.94
  const focus:V=close?[pose.head.p[0],pose.head.p[1]-.042,pose.head.p[2]]:
    [pose.pelvis.p[0]*track,wide?.895+.564*opening:1.269,pose.pelvis.p[2]*.76]
  const size=(close?(portrait?.433:.62):wide?2.079-1.237*opening:1.199)*(1.08-.16*push)
  const range=close?2.33:4.89
  const eye:V=[focus[0],focus[1]+(wide?.27:.051),focus[2]+range]
  const cam=camera(eye,focus,range/Math.max(size,(close?.351:wide?1.051-.42*opening:.82)*h/w))
  const world=new World(cam,w/h,h*detail)
  world.matte=true
  const lights:Lights={sun:[1.05,.984,.902],sky:[.886,.934,1.06],lamp:[1.3,2.1,2.7],power:1.15,mist:[.93,.82,.75],finish:ada?'ink':'portrait'}
  ctx.save()
  ctx.clearRect(0,0,w,h)
  if(!portrait){
    const wall=ctx.createLinearGradient(0,0,0,h)
    wall.addColorStop(0,ada?'#d9ba9b':'#90a4a9')
    wall.addColorStop(.72,ada?'#f8eada':'#e1edec')
    wall.addColorStop(1,ada?'#c9a587':'#8c989c')
    ctx.fillStyle=wall;ctx.fillRect(0,0,w,h)
    for(const leg of pose.legs){
      const {p}=leg.shoe
      const {x,y,f}=project(cam,w,h,[p[0],0,p[2]+.012])
      ctx.save()
      ctx.translate(x,y);ctx.scale(f,f*.17)
      const g=ctx.createRadialGradient(0,0,.01,0,0,.45)
      g.addColorStop(0,'rgba(28,19,28,'+Math.max(.12,.42-(p[1]-.083)*2)+')')
      g.addColorStop(.45,'#2f242a21');g.addColorStop(1,'#28252500')
      ctx.fillStyle=g;ctx.fillRect(-.46,-.46,.92,.92)
      ctx.restore()
    }
  }
  dress(world,pose,actor,skin)
  head(world,pose.head,actor,expression,skin)
  renderMeshes(ctx,w,h,cam,world,lights,detail,cpuPreview)
  ctx.restore()
}
