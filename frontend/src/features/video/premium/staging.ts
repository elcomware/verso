import {ease,elbow,type Pose,type Point} from './motion.ts'
const {sin,cos,PI}=Math

// Prop space is authoritative for the two grasps. Turn the book *and* its
// contact points, then solve back from each wrist to a mobile shoulder.
export function bookPose(p:Pose){
  const {t,prepare,raise,draw,lift,open}=p
  const x=411+10*sin(t*1.43)-30*lift+22*draw-12*prepare+(p.wave?25*sin(6*t)*raise:0)
  const y=816+15*prepare-119*raise-48*open-4*p.breathe-7*p.beat+(p.wave?22*sin(t*4)*raise:0)
  const roll=-.066+.076*raise+.045*lift+.024*sin(1.76*t)-.036*prepare
  const angle=.84+.47*open+.019*sin(2.3*t)
  const w=249*sin(angle),h=236*cos(angle)
  const left=-w+6+34*open,right=w-47-9*open
  const ly=96-h*.39,ry=105-h*.32
  const arms=([-1,1] as const).map(side=>{
    const ax=side<0?left-16:right+12,ay=side<0?ly+3:ry+8
    const wrist:Point=[x+ax*cos(roll)-ay*sin(roll),y+ax*sin(roll)+ay*cos(roll),223+43*raise-24*open+side*10*draw]
    const shoulder:Point=[(side<0?234:629)+side*(8*open-5*raise), (side<0?519:508)-12*raise+side*61*roll,19*raise]
    return {wrist,shoulder,side}
  })
  return {x,y,w,h,roll,left,right,ly,ry,angle,arms}
}

export function penPose(p:Pose){
  const {f,t,prepare,raise,draw,lift}=p
  // A single continuous stroke, followed by an outward sweep. The stylus
  // leads the hand slightly and the shoulder begins lifting before the wrist.
  const arc=ease(f,.225,.472)*2*PI
  const wave=p.wave?raise:0
  const x=296-19*prepare+46*raise+69*draw*cos(arc)-124*lift+8*sin(t*2.4)+wave*(-107+48*sin(t*5))
  const y=816+14*prepare-158*raise-60*draw*sin(arc)-150*lift+6*p.breathe-8*p.beat-214*wave
  const aim=.19+.055*prepare-.25*raise-.58*lift+.058*sin(t*3.65)-.22*draw*sin(arc+.33)-.74*wave
  const wrist:Point=[x,y,205+60*raise+24*draw-36*lift-20*wave]
  const shoulder:Point=[295+9*draw-12*(lift+wave),482-8*raise-16*(lift+wave)+4*prepare,18*draw+16*raise]
  const joint=elbow(shoulder,wrist,-1,264)
  const wristAngle=Math.atan2(y-joint[1],x-joint[0])
  // The painted hand points 36 degrees above its local axis. Soften the
  // wrist limit when the hand relaxes below the elbow.
  const neutral=wristAngle+PI/5
  const angle=neutral+.61*Math.tanh((aim-neutral)/.61)
  return {x,y,angle,wristAngle,wrist,shoulder}
}
