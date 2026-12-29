import {add,at,bound,cos,cross,dot,len,mix,mul,norm,origin,PI,point,sin,smooth,sub,type Frame,type V} from '../stage3d/geometry.ts'
import {play} from '../premium/motion.ts'
import type {Stage} from '../stage3d/validateStage.ts'

export type BodyPose={
  pelvis:Frame
  torso:Frame
  head:Frame
  arms:{side:number;shoulder:V;elbow:V;wrist:V;palm:Frame;point:number}[]
  legs:{side:number;hip:V;knee:V;shoe:Frame}[]
}

// Floor marks use metres, +Y up, actor facing +Z. A mark describes the
// landing of ONE shoe. Its partner keeps its previous transform until lift.
type Mark=[number,number,number]
const walk:Mark[]=[
  [-.91,-.25,0],[-.91,-.25,.62],
  [-.91,-.25,1.06],[-.57,-.15,1.27],[-.21,-.05,1.3],[.15,.05,1.3],[.5,.15,1.32],[.5,.15,1.67],
  [.51,.13,2.42],[.51,.11,3.14],[.5,.11,3.92],[.49,.11,4.71],
  [.245,.10,4.72],[0,.08,4.85],[0,.08,5.39],[0,.08,2*PI],[0,.08,2*PI],
]
// A five-second scene needs a shorter route. Playing all sixteen steps
// in it would more than double a comfortable walking cadence.
const shortWalk:Mark[]=[
  [-.49,-.17,0],[-.49,-.17,.77],[-.36,-.12,1.26],[-.04,-.02,1.32],
  [.27,.06,1.61],[.33,.07,2.4],[.33,.07,Math.PI],[.33,.06,3.92],
  [.29,.05,4.7],[.04,.05,5.4],[0,.05,2*PI],[0,.05,2*PI],
]
const turn:Mark[]=Array.from({length:10},(_,i)=>[0,0,Math.min(8,i)*PI/4])
const standing:Mark[]=[[0,0,0]]
const sides=[-1,1] as const
function frame(mark:Mark){return at(origin,[mark[0],0,mark[1]],mark[2])}
function touchdown(mark:Mark,side:number):V{return point(frame(mark),[side*.096,.083,0])}
function stations(path:Mark[]){
  return path.map((mark,i)=>{
    const prev=path[Math.max(0,i-1)],side=i%2?1:-1
    const [x,,z]=mix(touchdown(mark,side),touchdown(prev,-side),.5)
    return [x,z,(mark[2]+prev[2])*.5] as Mark
  })
}
const centres=new Map([walk,shortWalk,turn,standing].map(path=>[path,stations(path)]))
// Centre of gravity and look direction travel continuously through foot
// strikes. Endpoints have zero velocity and can safely hold a talking pose.
function sample(path:Mark[],step:number):Mark{
  const last=path.length-1
  if(step<=0||step>=last)return path[step<=0?0:last]
  const j=Math.floor(step),x=step-j,a=path[j],b=path[j+1]
  return a.map((v,k)=>{
    const m=j?(b[k]-path[j-1][k])*.5:0
    const n=j+1<last?(path[j+2][k]-v)*.5:0
    return v+(b[k]-v)*smooth(x)+x*(1-x)*((1-x)*m-x*n)
  }) as Mark
}
export function footwork(s:Stage,t:number,duration:number){
  const path=s.pip==='walk'?(duration>=7.5?walk:shortWalk):s.pip==='turn'?turn:standing
  const last=path.length-1
  const period=path===turn?.488:.413
  // Leave a beat for the presenter to address the audience. The camera
  // never changes timing or foot placement.
  const approach=path===walk?Math.min(1.42,duration*.155):Math.min(.24,duration*.04)
  const span=Math.max(last*.36,Math.min(last*period,duration*(path===walk?.765:.865)))
  const progress=bound((t-approach)/Math.max(.001,span))
  const step=progress*last
  const trajectory=centres.get(path)!
  const [x,z,yaw]=sample(trajectory,step)
  const ahead=sample(trajectory,step+.6)[2]-yaw
  const effort=smooth(step/.75)*smooth((last-step)/.8)
  const next=sample(trajectory,step+.5),lastStep=sample(trajectory,step-.5)
  const speed=bound(Math.hypot(next[0]-lastStep[0],next[1]-lastStep[1])/.34)
  const feet=sides.map(side=>{
    const starts=side===1?0:1
    const j=starts+2*Math.floor((step-starts)/2)
    const phase=bound((step-j-.045)/.88),swing=smooth(phase)
    const from=path[Math.max(0,Math.min(last,j-1))],to=j<last&&j>=0?path[j+1]:from
    const a=touchdown(from,side),b=touchdown(to,side)
    const lift=from===to||phase===0||phase===1?0:sin(phase*PI)**2
    const weight=bound(len(sub(b,a))/.65)
    const p=mix(a,b,swing)
    const angle=from[2]+swing*(to[2]-from[2])
    const out=side*lift*(.024+.034*(1-weight))
    p[0]+=cos(angle)*out;p[2]-=sin(angle)*out
    // Roll off the toe, then lead with the heel. Lift is zero at both
    // contacts so the floor constraint is exact on every held frame.
    p[1]+=lift*(.059+.047*weight)
    const shoe=at(origin,p,angle+.067*side,lift*(.46-.79*phase)*weight)
    return {side,shoe,lift}
  })
  return {feet,x,z,yaw,ahead,step,effort,speed}
}

function bend(root:V,end:V,pole:V,upper:number,lower:number):V{
  const d=sub(end,root),r=len(d),a=norm(d)
  const reach=(upper*upper-lower*lower+r*r)/(2*Math.max(r,.0001))
  const perp=norm(sub(pole,mul(a,dot(a,pole))))
  return add(add(root,mul(a,reach)),mul(perp,Math.sqrt(Math.max(0,upper*upper-reach*reach))))
}
const lengthLimit=(n:number,limit:number)=>limit-.5*(limit-n+Math.hypot(n-limit,.009))
export function performanceAt(stage:Stage,time:number,duration:number){
  const t=Math.min(Math.max(time,0),duration),p=play(stage,t,duration)
  const {feet,x,z,yaw,ahead,step,effort,speed}=footwork(stage,t,duration)
  const walk=stage.pip==='walk'||stage.pip==='turn'
  const walkBeat=sin(PI*step),stride=cos(PI*step),swing=speed*effort
  const quiet=1-effort
  const weight=-effort*walkBeat*.043+quiet*.014*sin(1.53*t)
  const base=at(origin,[x,0,z],yaw)
  const roll=effort*.044*walkBeat+quiet*.018*sin(1.52*t)
  const pelvicYaw=.097*stride*swing
  const pelvic=at(base,[weight,0,0],pelvicYaw,0,roll)
  let h=.946-.018*effort*stride**2+.003*p.breathe
  for(const {side,shoe} of feet){
    const diff=sub(point(pelvic,[side*.091,0,0]),shoe.p)
    const maxH=Math.sqrt(Math.max(.001,.862**2-diff[0]**2-diff[2]**2))-diff[1]
    h=lengthLimit(h,maxH)
  }
  const pelvis={...pelvic,p:add(pelvic.p,[0,h,0])}
  const legs=feet.map(({side,shoe})=>{
    const hip=point(pelvis,[side*.091,0,0])
    const dir=norm(add(base.z,shoe.z))
    const knee=bend(hip,shoe.p,add(dir,mul(base.x,side*.085)),.439,.425)
    return {side,hip,knee,shoe}
  })
  const active=stage.pip==='wave'||stage.pip==='point'
  const gesture=active?p.raise:0
  const twist=-.114*stride*swing+.37*ahead+.045*sin(t*1.7)*quiet-.21*gesture
  const torso=at(base,[weight,h,0],twist,.021+.057*swing+.012*p.breathe,-.68*roll-.034*gesture)
  const talk=stage.speaker==='pip'||stage.speaker==='both'
  const arms=sides.map(side=>{
    const lifted=side<0?gesture:0,pointing=stage.pip==='point'
    const speaking=talk&&side>0?quiet*(.31+.59*p.beat+.14*sin(t*2.26))*smooth(t/.72)*smooth((duration-t)/.56):0
    const shoulder:V=[side*((p.ada?.185:.213)-.012*lifted),.459+.021*lifted+.004*p.breathe,.009*speaking]
    const wave=lifted*sin(t*5)
    const upper=.31,lower=.268
    // Arm swing trails heel strikes and counter-rotates against the hips.
    const v=side*swing*cos(PI*step-.19)
    let wrist:V=[side*((p.ada?.249:.27)+.011*sin(1.7*t)), -.102+.041*v*v+.012*v,.055+.196*v]
    if(lifted){
      const goal:V=pointing?[-.70,.55,.197]:[-.367+.068*wave,.706,.255]
      wrist=mix(wrist,goal,lifted)
      wrist[2]+=.203*sin(lifted*PI)
      wrist[0]-=.13*sin(lifted*PI)
    }
    if(speaking)wrist=mix(wrist,[.379,.306+.092*sin(2.72*t),.43],speaking)
    const d=sub(wrist,shoulder)
    wrist=add(shoulder,mul(norm(d),lengthLimit(len(d),upper+lower-.007)))
    const elbow=bend(shoulder,wrist,[side*.46,-.76,-1],upper,lower)
    const direction=norm(sub(wrist,elbow))
    const goal:V=pointing?[-1,.08,.12]:[.32*wave,1,0]
    const y=norm(mix(direction,goal,lifted*.89))
    const turn=lifted*1.52+speaking*.93
    const facing:V=[-side*cos(turn),speaking*.72,sin(turn)]
    const xf=norm(cross(y,facing))
    const rotate=(v:V)=>sub(point(torso,v),torso.p)
    const palm={x:rotate(xf),y:rotate(y),z:rotate(cross(xf,y)),p:point(torso,wrist)}
    return {side,shoulder:point(torso,shoulder),elbow:point(torso,elbow),wrist:palm.p,palm,point:pointing?lifted:0}
  })
  const look=walk?.62*ahead-.08*swing:stage.pip==='point'?-.34*gesture:0
  const head=at(torso,[0,.693+.003*p.breathe,.024],look-.56*twist+.048*sin(t*1.6),
    .021+.051*p.beat+.012*sin(t*4.6)-.04*swing,-.38*roll+.025*sin(t*2.1))
  const pose:BodyPose={legs,pelvis,torso,arms,head}
  const expression={jaw:p.jaw,round:p.round,blink:p.blink,gazeX:3.1*look+.38*sin(3*t),gazeY:.61*sin(t*2.28),brow:p.brow}
  return {pose,expression}
}
