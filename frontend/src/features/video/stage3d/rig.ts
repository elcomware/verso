import {actorPlacement,actorActionTime,speechStrength} from './validateStage.ts'
import {physicalArticulation} from './articulation.ts'
import {abs,add,at,bound,cos,cross,dot,len,mix,mul,norm,O,origin,PI,point,sin,smooth,sub,tau,type Frame,type V,type World} from './geometry.ts'
import type {Action,Stage} from './validateStage.ts'
import {actorModel} from './human.ts'

export const iron=0x203440,brass=0xe6a04b,steel=0x6e96a1,ivory=0xffebbd,coal=0x101e2a
const copper=0xad542d
const poses={pip:-1.04,nori:1.03}

export function actorPosition(id:'pip'|'nori',action:Action,t:number,duration:number,center=false){
  const g=id==='pip'?1:-1
  const walk=action==='walk'?smooth(t/Math.min(2.5,duration*.87)):1
  const x=(center?0:poses[id])-g*(1-walk)*1.8
  const stride=walk*tau*2
  const step=action==='walk'?Math.sin(PI*walk)**.33:0
  return {x,step,stride,z:(id==='pip'?.12:-.04)-(1-walk)*.73}
}

// Grounded placement is shared by rig, camera and actual world geometry.
export function placedActorPosition(s:Stage,id:'pip'|'nori',t:number,duration:number){
 const center=s.setting==='studio'&&actorModel(s,id==='pip'?'nori':'pip')==='hidden'
 const p=actorPosition(id,s[id]??'idle',actorActionTime(s,id,t,duration),duration,center)
 const mark=actorPlacement(s,id)
 return {...p,x:p.x+mark.x,z:p.z+mark.z}
}

// The elbow/knee lies on a circle where the two rigid link spheres intersect.
// Bias the bend toward the pole so it cannot invert near full extension.
function bend(a:V,b:V,pole:V,length:number):V {
  const axis=norm(sub(b,a)),u=norm(sub(pole,mul(axis,dot(pole,axis))))
  return add(mix(a,b,.5),mul(u,Math.sqrt(Math.max(.0001,length**2-dot(sub(b,a),sub(b,a))*.25))))
}
function limb(world:World,f:Frame,a:V,b:V,r:number,paint:number){
  world.rod(f,a,b,r*.7,iron)
  world.rod(f,mix(a,b,.14),mix(a,b,.84),r,paint)
  world.rod(f,mix(a,b,.19),mix(a,b,.29),r*1.055,brass)
  world.rod(f,mix(a,b,.72),mix(a,b,.79),r*1.06,steel)
}

export function actor(w:World,s:Stage,id:'pip'|'nori',t:number,duration:number){
  const act=s[id]??'idle'
  if(act==='hide')return
  const pip=id==='pip',g=pip?1:-1
  const actionT=actorActionTime(s,id,t,duration)
  const {x,z,step,stride}=placedActorPosition(s,id,t,duration)
  const wind=s.wind??.25,phase=pip?0:1.84,beat=t*2.63+phase,actionBeat=actionT*2.63+phase
  const voice=s.speaker===id||s.speaker==='both'
  const start=s.talkFrom??0,end=s.talkUntil??duration,word=t-start
  const talking=voice?smooth(word/.08)*smooth((end-t)/.12):0
  // The recorded envelope follows the cue when its in/out points change.
  // Hand-authored dialogue without a recording uses a procedural articulation.
  let vowel=bound(.45+.39*sin(word*25+phase)+.28*sin(word*43+1)+.16*cos(word*12))
  if(s.speechCurve&&talking>0){
    const curve=s.speechCurve,index=bound(word/(end-start))*(curve.length-1)
    const left=Math.floor(index),f=index-left
    vowel=(parseInt(curve[left],16)*(1-f)+parseInt(curve[Math.ceil(index)],16)*f)/15
  }
  const shape=physicalArticulation(s,id,t,duration,talking*vowel)
  const jaw=shape?.jaw??talking*vowel*speechStrength(s)
  const action=smooth(actionT/.65)*smooth((duration-actionT)/.45)
  const worried=act==='worry'?action:0,fix=act==='fix'?action:0
  const joy=act==='cheer'?action:0,look=act==='look'?action:0
  const jump=joy*Math.max(0,1-((actionT%1.32-.48)/.31)**2)*.24
  const turn=g*((pip?.36:.4)+step*.61+fix*.13+.035*sin(.77*beat))
  const base=at(origin,[x,jump,z],turn)
  const hipH=(pip?.59:.84)+.04*step*abs(sin(stride))-.035*fix
  const torso=at(base,[0,hipH,0],.055*step*sin(stride),.16*fix+.14*worried-.04*joy,
    .017*sin(beat)+.04*step*cos(stride)-g*(.1*fix+.06*worried))
  const height=pip?.58:.75,neck=height+.17+.015*sin(beat)
  const size=pip?.34:.315,part=pip?0xfa6725:0x1e9d99,trim=pip?0xe85018:0x107476,tint=pip?0xffb348:0x66e2c4
  w.shadow(origin,[x+.14,.009,z-.17],.79,.64,.34)
  for(const side of [-1,1]){
    const ankle:V=[side*.178,.13+step*.19*Math.max(0,side*sin(stride)),step*.23*side*cos(stride)+.025*side]
    const hip:V=[side*.16,hipH,0],knee=bend(hip,ankle,[side*.11,0,1],pip?.252:.38)
    w.shadow(origin,point(base,[ankle[0],.012-jump,ankle[2]]),.24,.3,.5)
    w.joint(base,hip,.109,iron)
    limb(w,base,hip,knee,.082,steel)
    w.joint(base,knee,.107,coal)
    w.disc(base,add(knee,[0,0,.095]),.067,.036,brass)
    limb(w,base,knee,ankle,.102,part)
    w.box(base,add(ankle,[0,-.076,.045]),[.302,.094,.425],coal,true)
    w.box(base,add(ankle,[0,-.001,.047]),[.28,.143,.393],trim,true)
    w.box(base,add(ankle,[0,.016,.151]),[.285,.105,.19],part,true)
    for(const k of [-1,0,1])w.box(base,add(ankle,[k*.058,.027,.25]),[.027,.044,.014],brass)
  }
  w.cyl(torso,[0,.03,0],size*.85,.122,coal)
  w.cyl(torso,[0,.098,0],size*.85,.04,brass)
  w.box(torso,[0,height*.56,0],[size*2,height*.88,.497],part,true)
  w.box(torso,[0,height*.22,.005],[size*2+.019,.099,.513],trim,true)
  w.box(torso,[0,height*.22,.012],[size*2+.028,.024,.518],ivory)
  w.box(torso,[0,height-.028,0],[size*2+.02,.093,.49],trim,true)
  w.cyl(torso,[0,height+.071,0],.119,.25,iron)
  for(let j=0;j<3;j++)w.cyl(torso,[0,height+j*.058,0],.137,.029,steel)
  if(pip){
    // Brass clips and a buckled leather mail satchel.
    w.box(torso,[0,.32,-.347],[.57,.54,.28],0x773e28,true)
    w.box(torso,[0,.47,-.408],[.61,.24,.204],0xad5a2f,true)
    for(const i of [-1,1]){
      w.box(torso,[i*.195,.34,-.499],[.06,.46,.04],0x553225)
      w.box(torso,[i*.195,.34,-.525],[.09,.085,.024],brass)
    }
    w.box(at(torso,[0,.31,.264],0,0,-.73),O,[.09,.725,.04],0x643220)
    w.box(torso,[-.073,.305,.299],[.297,.192,.058],brass,true)
    w.box(torso,[-.073,.305,.334],[.25,.15,.026],ivory)
    for(const i of [-1,1])w.rod(torso,[-.073,.28,.352],[-.073+.12*i,.362,.352],.013,copper)
  }else{
    w.box(torso,[0,.405,-.292],[.5,.46,.205],iron,true)
    for(let j=0;j<4;j++)w.box(torso,[0,.31+j*.056,-.4],[.35,.023,.02],steel)
    w.disc(torso,[0,.43,.25],.19,.057,iron)
    w.disc(torso,[0,.43,.282],.152,.025,brass)
    w.disc(torso,[0,.43,.299],.122,.022,ivory)
    for(let j=-3;j<=3;j++){
      const a=j*.57
      w.rod(torso,[sin(a)*.083,.43+cos(a)*.083,.317],[sin(a)*.103,.43+cos(a)*.103,.317],.006,coal)
    }
    const angle=.54*sin(beat*1.55)
    w.rod(torso,[0,.43,.32],[sin(angle)*.103,.43+cos(angle)*.103,.32],.008,0xcd341b)
    w.disc(torso,[0,.43,.328],.025,.017,iron)
  }
  for(const side of [-1,1]){
    const active=side===g
    const shoulder:V=[side*(size+.029),height-.09,0]
    let hand:V=[side*(size+.123),-.059+.035*cos(beat),.154+step*.32*sin(stride)*side]
    const reach:V=[side*.493,.171+.059*sin(actionBeat*3),.56]
    const branch=(goal:V,n=1)=>{hand=mix(hand,goal,action*n)}
    if(act==='cheer')branch([side*.675,height+.433+.095*sin(actionBeat*3),.09])
    else if(act==='wave'&&!active)branch([side*(.695+.122*sin(actionBeat*3)),height+.35,.25])
    else if(act==='worry')branch([side*.219,height-.04,.444])
    else if(act==='fix'&&active)branch(reach)
    else if(act==='reach')branch([side*.279,height-.32,.676])
    else if(act==='point'&&active)branch([side*.794,height+.164,.396])
    else if(active&&voice)hand=mix(hand,[side*.506,height-.243+.085*sin(beat*1.73),.398],smooth(t/.65)*smooth((duration-t)/.45)*talking)
    const elbow=bend(shoulder,hand,[side*.76,-.7,-.82],pip?.341:.414)
    w.joint(torso,shoulder,.142,iron)
    w.joint(torso,add(shoulder,[side*.073,0,0]),.122,part)
    limb(w,torso,shoulder,elbow,.078,steel)
    w.joint(torso,elbow,.095,iron)
    limb(w,torso,elbow,hand,.087,trim)
    const palm=at(torso,hand,.11*side,0,act==='wave'?-side*.34*sin(actionBeat*3):0)
    w.box(palm,O,[.194,.178,.149],iron,true)
    w.disc(palm,[0,0,.075],.057,.015,brass)
    const up=act==='cheer'||act==='wave'||act==='worry'||act==='point'
    for(let j=-1;j<=1;j++){
      const l=act==='point'&&j===1?.191:.108
      w.rod(palm,[j*.052,(up?.05:-.05),0],[j*.068,(up?l:-l),.046],.026,steel)
      w.joint(palm,[j*.068,(up?l:-l),.046],.027,ivory)
    }
    if(act==='fix'&&active&&!pip){
      const wrench=at(palm,[0,0,.087],0,.17,-.43+.56*sin(actionBeat*3))
      w.box(wrench,[0,.14,0],[.051,.52,.044],steel,true)
      w.disc(wrench,[0,.31,0],.093,.058,steel)
      for(const i of [-1,1])w.box(wrench,[i*.065,.381,0],[.045,.123,.06],ivory)
    }
  }
  const nod=.04*sin(beat)+talking*(.049*sin(beat*2.45)+jaw*.045)
  const h=at(torso,[0,neck+.263,0],g*(.153+.113*sin(beat*.39)-.36*look)-turn*step*.36,
    (pip?-.099:.082)+nod-.37*look-.13*joy+.19*fix,.046*sin(beat*.67)+g*worried*.177)
  w.box(h,[0,.03,0],[pip?.955:.89,.626,.602],part,true)
  w.box(h,[0,.045,.258],[pip?.92:.85,.441,.177],iron,true)
  w.box(h,[0,.315,-.01],[.731,.108,.467],trim,true)
  w.box(h,[0,.371,-.005],[.327,.018,.4],ivory,true)
  w.cyl(h,[0,.395,0],.091,.067,brass)
  const antenna:V=[-.045*g+wind*.105*sin(t*6.5)+.035*sin(beat),.604+.025*sin(beat),-.035]
  w.rod(h,[0,.411,0],antenna,.019,iron)
  w.joint(h,antenna,.063,tint,.83)
  w.glow(h,antenna,.161,pip?'#ff8928':'#72f5ed',.35)
  const blink=bound(1-abs(((t+(pip?.48:1.5))%3.65)-2.86)*11)
  for(const side of [-1,1]){
    const rim:V=[side*(pip?.217:.195),.066,.345]
    w.joint(h,[side*(pip?.472:.442),.048,0],.141,iron)
    for(const j of [0,1,2])w.cyl(at(h,[side*((pip?.54:.507)+j*.036),.048,0],0,0,PI/2),O,.138-j*.032,.04,[brass,trim,ivory][j])
    const eye=at(h,rim)
    const radius=pip?.212:.181
    w.disc(eye,O,radius,.102,pip?brass:ivory)
    w.disc(eye,[0,0,.054],radius*.905,.049,coal)
    if(blink<.93){
      const scale=(1-blink)*(1-.17*joy-.21*worried)
      w.ball(eye,[0,0,.081],[radius*1.52,radius*1.528*scale,.074],0xfff8d9,.68)
      const p:V=[g*(.029+.014*sin(.783*beat)),(.018*g+.036*look-.034*fix)*scale,.112]
      w.ball(eye,p,[.163,.188*scale,.048],0x123c49,.19)
      w.ball(eye,add(p,[0,0,.024]),[.113,.139*scale,.027],0x091321,.54)
      w.ball(eye,add(p,[-.026,.034*scale,.046]),[.048,.055*scale,.017],0xffffff,1)
      w.ball(eye,add(p,[.025,-.03*scale,.036]),[.019,.022*scale,.01],0xb6fff5,1)
    }else w.box(eye,[0,0,.091],[.21,.024,.025],tint,true,.62)
    w.box(at(eye,[0,radius+.015+talking*.023*sin(beat*4),.047],0,0,side*(-.07-.4*worried+.24*fix)),
      O,[.244,.047,.075],trim,true)
  }
  // Articulated chin, dark aperture and an enamel lip.
  const mouth=at(h,[0,-.189,.318],.0,jaw*.24)
  const aperture=1-(shape?.seal??0),width=1-.2*(shape?.round??0)+.14*(shape?.wide??0)
  w.box(mouth,[0,-.029-jaw*.03,0],[.343*width,shape?.seal!==undefined?.018+(.104+jaw*.094)*aperture:.122+jaw*.094,.079],coal,true)
  w.box(mouth,[0,-.028-jaw*.034,.042],[.193*width,shape?.seal!==undefined?.007+(.016+jaw*.083)*aperture:.023+jaw*.083,.015],pip?0xffac67:0x64efcf,true,.71)
  w.box(mouth,[0,-.089-jaw*.087,.021],[.37,.083,.139],part,true)
  for(const i of [-1,1])w.disc(mouth,[i*.125,-.09-jaw*.087,.096],.016,.014,brass)
  if(pip){
    w.cyl(torso,[0,neck-.063,0],.255,.092,0x9d2824)
    let scarf:Frame=at(torso,[-.168,neck-.087,-.195],0,0,.76)
    for(let j=0;j<8;j++){
      scarf=at(scarf,[0,0,0],0,-.06*cos(beat+j*.52),.37*sin(t*4+j*.62)*(wind+.17))
      w.box(scarf,[-.074,0,0],[.167,.116,.043],j===6?ivory:0xd23329,true)
      scarf=at(scarf,[-.143,0,0])
    }
  }
}
