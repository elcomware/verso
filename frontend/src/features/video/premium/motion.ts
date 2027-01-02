import {actorActionTime,speechStrength,type Stage} from '../stage3d/validateStage.ts'
export type Edition='ada'|'eli'
export type Point=[number,number,number]
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const clamp=(v:number)=>Math.min(1,Math.max(0,v))
export function ramp(t:number,a:number,b:number){
  const x=clamp((t-a)/(b-a))
  return x*x*(3-2*x)
}
// A reaching hand should have zero acceleration at contact as well as zero
// velocity. Use this for joints, leaving the shorter eyelid timing alone.
export function ease(t:number,a:number,b:number){
  const x=clamp((t-a)/(b-a))
  return x*x*x*(10+x*(-15+x*6))
}
// Actions follow shot duration. Blinks, breathing and speech keep real time.
// The native body articulation solver takes the unscaled mouth pose and
// applies the same strength once, after resolving its individual phonemes.
export function play(stage:Stage,time:number,duration:number,applyIntensity=true){
  const t=Math.min(duration,Math.max(time,0)),f=clamp(t/Math.max(duration,.001))
  const actionF=clamp(actorActionTime(stage,'pip',t,duration)/Math.max(duration,.001))
  const ada=stage.pipLook?.edition==='ada',a=stage.pip,show=a==='point'
  const demo=show||a==='reach',read=a==='look',wave=a==='wave'
  const begin=stage.talkFrom??0,end=stage.talkUntil??duration
  const cue=(a:number,b:number,c:number,d:number,x=actionF)=>ramp(x,a,b)*(1-ramp(x,c,d))
  const {sin,cos}=Math
  function envelope(offset:number,curve=stage.speechCurve){
    const v=t-begin+offset
    if(!['pip','both'].includes(stage.speaker??'')||v<0||v>=end-begin)return 0
    if(!curve)return (.45+.24*sin(v*24)+.18*sin(v*37))*ramp(v,0,.1)*ramp(end-begin-v,0,.12)
    const i=v/(end-begin)*(curve.length-1),j=Math.floor(i)
    return mix(parseInt(curve[j],16),parseInt(curve[Math.ceil(i)],16),i-j)/15
  }
  const rawJaw=clamp(.64*envelope(.018)+.20*envelope(-.025)+.16*envelope(.055))
  const rawRound=rawJaw*(stage.speechShape?envelope(.032,stage.speechShape):clamp(.3+.45*cos(t*10.5)+.42*sin(t*17)))
  // Average over a stressed syllable. Look up samples by scene time so a
  // seek, a slow preview and an offline render produce identical poses.
  let beat=0
  for(let k=-8;k<=8;k++)beat+=envelope(k/30-.045)*(9-Math.abs(k))/81
  const breathe=sin(2.07*t+.13*sin(t*1.5))
  const action=(a:number,b:number,c:number,d:number)=>ease(actionF,a,b)*(1-ease(actionF,c,d))
  const raise=demo?action(.047,.29,.785,.99):read?action(.04,.26,.78,.99):wave?action(.055,.22,.64,.9):0
  const open=demo?action(.34,.57,.78,.975):read?raise*.91:.28
  const draw=demo?action(.19,.31,.48,.67):0
  const lift=demo?action(.49,.735,.773,.974):0
  const prepare=demo?action(.008,.074,.075,.185):0
  const intent=(x:number)=>read?cue(.06,.19,.84,1,x):demo?
    (ada?cue(.1,.23,.35,.46,x)+.58*cue(.48,.55,.6,.71,x):
          cue(.22,.32,.39,.48,x)*.68+cue(.47,.57,.63,.77,x)):0
  const follow=(x:number)=>demo?cue(.63,.735,.82,.93,x):0
  const down=intent(actionF),across=follow(actionF)
  const blinkT=t%4.61
  const blink=Math.max(cue(.88,.94,.96,1.055,blinkT),cue(2.85,2.916,2.932,3.044,blinkT))
  const lean=sin(t*1.06+.43)+.38*sin(t*2.3)
  const sway=lean*7+(ada?1:-1)*(11*down-14*across)+(ada?8*draw-9*lift:-6*prepare)
  const nod=sin(t*4.19)*.016+beat*.021+sin(t*2.2)*.018
  const strength=applyIntensity?speechStrength(stage):1
  return {f,actionF,t,ada,show,wave,raise,open,draw,lift,prepare,jaw:rawJaw*strength,round:rawRound*strength,blink,beat,breathe,sway,
    shoulders:3.6*breathe+3.8*beat-4*prepare+5*raise,lean:lean*.011+(ada?.016:-.012)*(draw-lift),
    pitch:down*.30+nod-.05*across,
    yaw:sin(1.86*t)*.052+(ada?.15:-.075)*down-.27*across+sin(3.23*t)*.021,
    roll:sin(t*2.02)*.032+(ada?.08:-.067)*down+.059*across+.018*beat,
    brow:Math.sin(t*4.1)*1.5+beat*4+across*4-2*down,
    gazeX:(ada?3.8:0)*intent(actionF+.022)-5.7*follow(actionF+.018)+sin(t*3.9)*.5,
    gazeY:4.7*intent(actionF+.019)+1.9*follow(actionF+.019)+sin(t*2)*.39,
  }
}
export type Pose=ReturnType<typeof play>
// Solve both bones against a prop-space wrist with an outward pole.
export function elbow(s:Point,h:Point,side:number,length:number):Point{
  const d=h.map((c,i)=>c-s[i])
  const span=Math.max(.001,Math.hypot(...d)),dir=d.map(c=>c/span)
  const pole=[side*.94,1,-.49],dot=pole.reduce((sum,x,i)=>sum+x*dir[i],0)
  const normal=pole.map((c,i)=>c-dir[i]*dot)
  const k=Math.sqrt(Math.max(0,length*length-span*span*.25))/Math.max(.001,Math.hypot(...normal))
  return s.map((c,i)=>c+.5*d[i]+normal[i]*k) as Point
}
