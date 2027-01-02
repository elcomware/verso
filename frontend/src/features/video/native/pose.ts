import {add,at,bound,cos,cross,dot,len,mix,mul,norm,origin,PI,point,sin,smooth,sub,type Frame,type V} from '../stage3d/geometry.ts'
import {sole,shoeDepth} from './sole.ts'
import {notebookCentre} from './grip.ts'
import {delivery} from './speech.ts'
import {play,ease} from '../premium/motion.ts'
import {actorActionTime,isDepthWalk,type Stage} from '../stage3d/validateStage.ts'

export type BodyPose={
  pelvis:Frame
  torso:Frame
  head:Frame
  arms:{side:number;shoulder:V;elbow:V;wrist:V;palm:Frame;point:number;fingerCurl:number;spread:number;grip?:'notebook'}[]
  legs:{side:number;hip:V;knee:V;shoe:Frame}[]
}

// Floor marks use metres, +Y up, actor facing +Z. A mark describes the
// landing of ONE shoe. Its partner keeps its previous transform until lift.
type Mark=[number,number,number]
const walk:Mark[]=[
  [-1.05,-.25,0],[-1.03,-.24,.59],
  [-.91,-.19,1.04],[-.58,-.07,1.27],[-.21,.02,1.33],[.17,.09,1.40],[.52,.12,1.56],[.61,.10,1.94],
  [.64,.08,2.51],[.64,.06,PI],[.61,.03,3.84],[.56,.02,4.51],
  [.35,.025,4.77],[.063,.06,4.98],[0,.08,5.57],[0,.08,2*PI],[0,.08,2*PI],
]
// A five-second scene needs a shorter route. Playing all sixteen steps
// in it would more than double a comfortable walking cadence.
const shortWalk:Mark[]=[
  [-.49,-.17,0],[-.49,-.17,.77],[-.36,-.12,1.26],[-.04,-.02,1.32],
  [.27,.06,1.61],[.33,.07,2.4],[.33,.07,Math.PI],[.33,.06,3.92],
  [.29,.05,4.7],[.04,.05,5.4],[0,.05,2*PI],[0,.05,2*PI],
]
const turn:Mark[]=Array.from({length:10},(_,i)=>[0,0,Math.min(8,i)*PI/4])
// Travel along the floor normal to the camera. Each end eases into
// a shorter step so that a turn can start with both feet under the hips.
const lane=[-2.31,-2.01,-1.67,-1.325,-.985,-.64,-.30,0]
const inward:Mark[]=lane.map(z=>[0,z,0])
const outward:Mark[]=lane.slice().reverse().map(z=>[0,z,PI])
const approachPath:Mark[]=[...inward,[0,0,0]]
const departPath:Mark[]=[...outward,[0,lane[0],PI]]
function pivot(z:number,yaw:number):Mark[]{
  return [1,2,3,4].map(j=>[0,z,yaw+j*PI/4])
}
const roundTrip:Mark[]=[...inward,...pivot(0,0),...outward.slice(1),
  ...pivot(lane[0],PI),[0,lane[0],2*PI]]
const standing:Mark[]=[[0,0,0]]
const sides=[-1,1] as const
function frame(mark:Mark){return at(origin,[mark[0],0,mark[1]],mark[2])}
function touchdown(path:Mark[],j:number,side:number):V{
  const mark=path[j]
  const near=path[Math.max(0,j-1)],far=path[Math.min(j+1,path.length-1)]
  // Open the stance as the foot changes heading. Keep room for the toe
  // box on the inner arc of a turn, narrow the gait on straight runs.
  const turning=smooth((far[2]-near[2])/.91)
  const stance=j===0||j===path.length-1?.102:.079+.054*turning
  return point(frame(mark),[side*stance,sole.height,0])
}
function stations(path:Mark[]){
  // Average the path rather than foot positions. During a pivot the two
  // ankles describe opposing arcs that should not shake the whole body.
  return path.map((m,i)=>mix(m,path[Math.max(0,i-1)],.5))
}
const centres=new Map([walk,shortWalk,turn,standing,approachPath,departPath,roundTrip].map(path=>[path,stations(path)]))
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
export function takeClock(stage:Stage,local:number,span:number){
  const duration=stage.takeDuration??span
  const t=Math.min(duration,(stage.takeStart??0)+Math.max(0,Math.min(local,span)))
  return {t,duration}
}
export function footwork(s:Stage,local:number,span:number){
  const {t,duration}=takeClock(s,local,span)
  return steps(s,actorActionTime(s,'pip',t,duration),duration)
}
function steps(s:Stage,t:number,duration:number){
  const path=s.pip==='approach'?approachPath:s.pip==='depart'?departPath:s.pip==='roundTrip'?roundTrip:
    s.pip==='walk'?(duration>=7.5?walk:shortWalk):s.pip==='turn'?turn:standing
  const last=path.length-1
  const period=path===turn?.488:.413
  // Leave a beat for the presenter to address the audience. The camera
  // never changes timing or foot placement.
  const approach=path===roundTrip?.2:path===walk?Math.min(1.42,duration*.155):Math.min(.24,duration*.04)
  const span=Math.max(last*.36,Math.min(last*period,duration*(path===walk?.765:.865)))
  const progress=bound((t-approach)/Math.max(.001,span))
  const step=progress*last
  const trajectory=centres.get(path)!
  const [x,z,yaw]=sample(trajectory,step)
  // Begin looking towards the turn before the first step, then free the
  // hands for conversation gradually as the walking cycle ends.
  const ahead=(sample(trajectory,step+.74)[2]-yaw)*smooth((t-approach+.39)/.55)
  const available=last===0?1:smooth((approach+.36-t)/.82)+smooth((t-approach-span+.54)/.91)
  const effort=smooth(step/.75)*smooth((last-step)/.8)
  const next=sample(trajectory,step+.98),lastStep=sample(trajectory,step-.98)
  const speed=smooth(Math.hypot(next[0]-lastStep[0],next[1]-lastStep[1])/.76)
  // Shift onto the left foot before the first right heel rises. This
  // also works for short takes with only a fraction of a second of lead.
  const load=last?ease(t,Math.max(0,approach-.34),approach)*(1-ease(step,0,.62)):0
  const depth=shoeDepth(s.pipModel==='maya')
  const feet=sides.map(side=>{
    const starts=side===1?0:1
    const j=starts+2*Math.floor((step-starts)/2)
    const phase=bound((step-j-.012)/.955)
    // Separate ankle rotation from travel. At each end of the swing
    // a real patch of the sole stays fixed while the ankle arcs over it.
    const flight=bound((phase-.11)/.8)
    const swing=.33*smooth(flight)+.67*ease(flight,0,1)
    const first=Math.max(0,Math.min(last,j-1)),lastIndex=j<last&&j>=0?j+1:first
    const from=path[first],to=path[lastIndex]
    const a=touchdown(path,first,side),b=touchdown(path,lastIndex,side)
    const lift=from===to||phase===0||phase===1?0:sin(phase*PI)**2
    const travel=smooth(len(sub(b,a))/.69)
    const angle=from[2]+swing*(to[2]-from[2])
    const p=mix(a,b,swing)
    const clearance=sin(PI*flight)**2
    const opening=side*clearance*(.012+.039*(1-travel))
    const toe=ease(phase,0,.37)*(1-ease(phase,.31,.715))*(.065+.207*travel)
    const heel=ease(phase,.56,.817)*(1-ease(phase,.817,1))*(.04+.094*travel)
    const pitch=toe-heel
    const pivot=depth*(sole.centre+(pitch>0?sole.radius:-sole.radius))
    const forward=sole.height*sin(pitch)+pivot*(1-cos(pitch))
    const heading=angle+.067*side
    p[0]+=cos(angle)*opening+sin(heading)*forward
    p[2]-=sin(angle)*opening-cos(heading)*forward
    p[1]+=depth*((sole.centre+sole.radius)*sin(toe)+(sole.radius-sole.centre)*sin(heel))+sole.height*(cos(pitch)-1)+clearance*(.011+.011*travel)
    const shoe=at(origin,p,heading,pitch)
    return {side,shoe,lift}
  })
  return {feet,x,z,yaw,ahead,step,effort,speed,available,load}
}

function bend(root:V,end:V,pole:V,upper:number,lower:number):V{
  const d=sub(end,root),r=len(d),a=norm(d)
  const reach=(upper*upper-lower*lower+r*r)/(2*Math.max(r,.0001))
  const perp=norm(sub(pole,mul(a,dot(a,pole))))
  return add(add(root,mul(a,reach)),mul(perp,Math.sqrt(Math.max(0,upper*upper-reach*reach))))
}
const lengthLimit=(n:number,limit:number)=>limit-.5*(limit-n+Math.hypot(n-limit,.011))
export function performanceAt(stage:Stage,time:number,span:number){
  const {t,duration}=takeClock(stage,time,span)
  // A re-matched voice starts at local zero. Translate only the speech
  // endpoints, keeping blinks, action and body phrasing on the take clock.
  const shift=(stage.takeStart??0)-(stage.voiceStart??0)
  if(shift||stage.takeDuration&&stage.talkUntil===undefined){
    stage={...stage,talkFrom:(stage.talkFrom??0)+shift,talkUntil:(stage.talkUntil??span)+shift}
  }
  const p=play(stage,t,duration,false)
  const words=delivery(stage,t,duration,p)
  // Extending a cut holds its final pose and camera. A replacement voice
  // can run longer, so keep sampling just the lips on the unheld clock.
  const voiceTime=(stage.takeStart??0)+Math.max(0,Math.min(time,span))
  if(voiceTime>duration){
    const end=Math.max(duration,(stage.takeStart??0)+span)
    const lips=delivery(stage,voiceTime,end,play(stage,voiceTime,end,false))
    for(const key of ['jaw','round','wide','teeth','seal'] as const)words[key]=lips[key]
  }
  const actionT=actorActionTime(stage,'pip',t,duration)
  const {feet,x,z,yaw,ahead,step,effort,speed,available,load}=steps(stage,actionT,duration)
  const narrow=stage.pipModel==='maya'
  const walking=stage.pip==='walk'||stage.pip==='turn'||isDepthWalk(stage.pip)
  const stride=cos(PI*step),swing=speed*effort
  const quiet=1-effort
  const weightShift=sin(1.31*t+.32*sin(.76*t))*.82+.18*sin(2.36*t)
  const transfer=effort*sin(PI*(step+.092))
  const pointAt=stage.pip==='point'?p.raise:0
  const weight=-transfer*(.052-.02*speed)+quiet*.022*weightShift*(1-load)-.024*pointAt-.029*load
  const base=at(origin,[x,0,z],yaw)
  const roll=-transfer*(.028+.012*speed)+quiet*.023*weightShift*(1-load)-.025*pointAt-.015*load
  const pelvicYaw=.107*stride*swing+.14*ahead+.018*quiet*sin(1.27*t)
  const pelvic=at(base,[weight,0,0],pelvicYaw,0,roll)
  let h=.946-effort*(.006+.019*speed)*cos(PI*(step-.011))**2+.002*p.breathe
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
  const reading=stage.pip==='look'
  const raiseBook=reading?p.raise:0
  const gesture=stage.pip==='wave'||stage.pip==='point'?p.raise:0
  // Relax the pointing elbow while returning eye contact, then reaffirm
  // the point. The index finger stays extended throughout this movement.
  const reset=pointAt*ease(p.actionF,.445,.564)*(1-ease(p.actionF,.57,.673))
  const talk=stage.speaker==='pip'||stage.speaker==='both'
  const elapsed=t-(stage.talkFrom??0)
  const remaining=(stage.talkUntil??duration)-t
  const phrase=talk?ease(elapsed,-.19,.61)*ease(remaining,-.22,.44):0
  const emphasis=words.emphasis
  // Let one hand phrase a thought while the other settles. A long syllable
  // adds a small accent, never a new arm movement for each audio peak.
  const clock=elapsed+.16*sin(1.37*elapsed)+(narrow?0:.18)
  const open=phrase*available*(.67+.109*emphasis+.08*sin(t*2.37))
  const present=reading?0:open*(.32+.68*smooth(.51+.58*cos((clock-.97)*1.7)))
  const answer=stage.pip==='idle'||reading?open*.78*smooth(.25-.78*cos((clock-.86)*1.7)):0
  const twist=-.119*cos(PI*step-.19)*swing+.51*ahead+.037*sin(t*1.7)*quiet-.27*gesture+.119*(answer-present)
  const torso=at(base,[weight,h,0],twist,.022+.048*swing+.011*p.breathe+.029*phrase*emphasis,-.54*roll-.034*gesture)
  const arms=sides.map(side=>{
    const lifted=side<0?gesture:0,pointing=stage.pip==='point'
    const speaking=side>0?present*(1-.62*gesture):answer
    const upward=lifted*(pointing?.018:.034)+.009*speaking
    const shoulder:V=[side*((narrow?.185:.213)-.012*lifted),.459+upward+.005*p.breathe,.012*speaking+.018*lifted]
    const wave=lifted*(.80+.20*cos(actionT*2.42))*(sin(actionT*6.72+.34*sin(actionT*3.41))+.14*sin(actionT*2.13))
    // Blend directions, never endpoint distances. Even a very wide gesture
    // maintains the same humerus length as its relaxed resting pose.
    const arc=side*swing*cos(PI*step-.28)
    const angle=-.154+.294*arc+.022*sin(t*1.29+side)+.026*ahead*side
    const fore=angle+.353+.10*arc+.036*sin(t*1.67+side)
    let upper=norm([side*(.151+.023*arc),-cos(angle),sin(angle)])
    let lower=norm([side*(.094-.036*arc),-cos(fore),sin(fore)])
    if(speaking){
      upper=norm(mix(upper,[side*.309,-.955,.145],speaking))
      lower=norm(mix(lower,[side*(.072+.19*sin(1.48*t)),.485+.17*sin(2.66*t),.87],speaking))
    }
    if(lifted){
      const arc=sin(lifted*PI)
      const up:V=pointing?[-.925,-.076-.205*reset,.38+.13*reset]:[-.598,-.704,.38]
      const reach:V=pointing?[-.99,.24+.04*sin(2.36*actionT)+.149*reset,.073-.14*reset]:[.211+.303*wave,.969,.254]
      upper=norm(add(mix(upper,up,lifted),[-.205*arc,0,.265*arc]))
      lower=norm(add(mix(lower,reach,lifted),[-.173*arc,0,.825*arc]))
    }
    const holding=reading&&side===1
    if(holding){
      // Carry the pad at the waist, then raise it to chest height. Move
      // the upper arm first and let the forearm follow into the hold.
      const lead=ease(p.actionF,.012,.207)*(1-ease(p.actionF,.804,1))
      upper=norm([.15-.035*lead,-1,.285+.315*lead])
      lower=norm([-.50-.045*raiseBook,.035+.57*raiseBook+.035*sin(actionT*2.21),.89])
    }
    const elbow=add(shoulder,mul(upper,.31))
    const wrist=add(elbow,mul(lower,.268))
    if(holding){
      const tilt=.94-.42*raiseBook+.022*sin(actionT*2.37)
      const palm=at(torso,wrist,PI+.235,-tilt,-.32)
      return {side,shoulder:point(torso,shoulder),elbow:point(torso,elbow),wrist:palm.p,palm,
        point:0,fingerCurl:0,spread:0,grip:'notebook' as const}
    }
    const goal:V=pointing?[-1,.047,.067]:[.203+.579*wave,1,.206]
    const y=norm(mix(lower,goal,lifted*.82))
    const turn=lifted*1.52+speaking*1.40
    const facing:V=[-side*cos(turn),1.03*speaking-.69*lifted*Number(pointing),sin(turn)]
    const xf=norm(cross(y,facing))
    const rotate=(v:V)=>sub(point(torso,v),torso.p)
    const palm={x:rotate(xf),y:rotate(y),z:rotate(cross(xf,y)),p:point(torso,wrist)}
    const greeting=pointing?0:lifted
    const fingerCurl=bound(.227+.025*sin(t*1.8+side)+.047*arc-.123*speaking-.16*greeting)
    const spread=bound(.09+.03*sin(1.75*t+side)+.68*speaking+.76*greeting)
    return {side,shoulder:point(torso,shoulder),elbow:point(torso,elbow),wrist:palm.p,palm,point:pointing?lifted:0,fingerCurl,spread}
  })
  // Eyes arrive first, followed by the head, sternum and finally the hips.
  const check=stage.pip==='point'?ease(p.actionF,.029,.23)*(1-ease(p.actionF,.46,.62)):0
  // A short saccade leads the head to the target. Let the eyes come
  // back to the audience before the index finger withdraws.
  const eyeLead=stage.pip==='point'?ease(p.actionF,.008,.057)*(1-ease(p.actionF,.414,.479)):0
  const look=walking?.83*ahead-.054*swing:-.53*check
  const nod=.044*emphasis+.025*phrase*sin(4.2*t+.6*sin(2*t))
  const head=at(torso,[0,.693+.003*p.breathe,.024],look-.76*twist+.059*sin(t*1.63)+.048*(present-answer),
    .008+nod+.013*sin(t*2.14)-.053*swing,-.52*roll+.031*sin(t*1.81)-.035*present)
  const pose:BodyPose={legs,pelvis,torso,arms,head}
  const glance=(start:number,end:number)=>ease(t,start,start+.078)*(1-ease(t,end,end+.108))
  let gazeX=3.53*look-3.28*eyeLead+1.22*glance(.31,.68)-1.78*glance(1.11,1.69)+1.65*glance(4.87,5.58)-.41*sin(2.1*t)
  let gazeY=.41*sin(t*2.28)+1.41*glance(2.7,3.09)-.66*check
  if(reading){
    // Look at the actual page in world space, with an audience glance
    // between lines. Reads depend only on the take clock, even on a seek.
    const target=sub(point(arms[1].palm,notebookCentre(narrow)),head.p)
    const yawToPage=Math.atan2(dot(target,head.x),dot(target,head.z))
    const down=Math.atan2(-dot(target,head.y),Math.hypot(dot(target,head.x),dot(target,head.z)))
    const glanceAt=(f:number)=>ease(f,.09,.235)*(1-ease(f,.49,.615)+.76*ease(f,.67,.74))*(1-ease(f,.75,.86))
    const follow=glanceAt(p.actionF),eyes=glanceAt(p.actionF+.04)
    pose.head=at(head,[0,0,0],yawToPage*.76*follow,down*.77*follow)
    gazeX=gazeX*(1-eyes)+eyes*(yawToPage*4.8+1.43*sin(12*actionT))
    gazeY=gazeY*(1-eyes)+eyes*Math.min(6.5,down*11.8)
  }
  const expression={...words,blink:p.blink,gazeX,gazeY,brow:1.2*sin(2.91*t)+3.9*emphasis+2.31*check}
  return {pose,expression}
}
