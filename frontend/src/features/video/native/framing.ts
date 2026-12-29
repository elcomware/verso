import {camera,smooth,type V} from '../stage3d/geometry.ts'
import {isDepthWalk,type Stage} from '../stage3d/validateStage.ts'
import {takeClock,type BodyPose} from './pose.ts'

export function bodyCamera(stage:Stage,pose:BodyPose,time:number,duration:number,aspect:number,portrait=false){
  const frame=stage.camera,close=frame==='pip',wide=frame==='wide'
  const take=takeClock(stage,time,duration)
  const progress=smooth(take.t/Math.max(take.duration,.001)),push=stage.move==='dolly'?progress:stage.move==='pull'?1-progress:.5
  // A wide pull starts on the speaker, then reveals the entire stride
  // without a cut or a second performance.
  const opening=wide&&!portrait&&stage.move==='pull'&&stage.pip==='walk'
    ?1-smooth((take.t/Math.max(.001,Math.min(take.duration,9))-.066)/.191):0
  const track=wide&&!portrait&&aspect>1.25?.48+.52*opening:.94
  const focus:V=close?[pose.head.p[0],pose.head.p[1]-.042,pose.head.p[2]]:
    [pose.pelvis.p[0]*track,wide?.895+.564*opening:1.269,pose.pelvis.p[2]*.76]
  const reading=close&&!portrait&&stage.pip==='look'
  const size=(reading?.98:close?(portrait?.433:.62):wide?2.079-1.237*opening:1.199)*(1.08-.16*push)
  // A wide still is a locked camera. Frame the whole route once,
  // including the approach and the settling beat. A cut shares its take.
  let width=close?.351:wide?1.051-.42*opening:.82
  if(!portrait&&wide&&(!stage.move||stage.move==='still')){
    const travelling=stage.pip==='walk'
    const full=take.duration>=7.5
    focus[0]=travelling?(full?-.20:-.08):0
    focus[2]=0
    if(travelling)width=full?2.62:1.82
    else if(stage.pip==='point')width=2.32
    else if(stage.pip==='wave')width=1.54
  }
  // Leave space along the pointing arm for a teacher's editable target.
  // Keep the framing independent of the gesture phase, even after a cut.
  if(!portrait&&!wide&&!close&&stage.pip==='point'){
    focus[0]=-.34
    focus[2]=0
    width=1.72
  }
  if(reading){
    focus[0]=.052
    focus[1]=1.395
    focus[2]=.16
    width=.69
  }
  // Preserve perspective on a depth walk. Following the pelvis along
  // Z would cancel most of the change in apparent size and floor depth.
  const depth=!portrait&&wide&&isDepthWalk(stage.pip)
  if(depth){
    focus[0]=focus[2]=0
    width=1.12
  }
  const range=close?2.33:depth?3.52:4.89
  // Use a low, level view down the lane. Even the far heel must land
  // below the back wall in the room, with room for its contact shadow.
  const eye:V=[focus[0],focus[1]+(depth?0:wide?.27:.051),focus[2]+range]
  const cam=camera(eye,focus,range/Math.max(size,width/aspect))
  return {cam,focus,size,depth}
}
