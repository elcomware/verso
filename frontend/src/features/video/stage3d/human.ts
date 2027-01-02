import {actorActionTime,speechStrength,actorPlacement} from './validateStage.ts'
import {physicalArticulation,type Articulation} from './articulation.ts'
import {abs,add,at,bound,cos,cross,dot,len,mix,mul,norm,O,origin,PI,point,project,sin,smooth,sub,tau,
  type Camera,type Frame,type Lights,type V,type World} from './geometry.ts'
import {garment,palmSkin} from './skin.ts'
import {footwear,shorts,skirt} from './wardrobe.ts'
import type {Look} from '../characters/parts.ts'
import type {Stage} from './validateStage.ts'

import {cast as actorModel,skinTones,outfits,type Slot} from './characterDirection.ts'
export {actorModel}
const sides=[-1,1] as const
const gold=0xf6b638,cream=0xfff2dd
function tone(c:number,m:number){
  const scale=(x:number)=>Math.min(255,Math.round((x&255)*m))
  return scale(c>>16)<<16 | scale(c>>8)<<8 | scale(c)
}

// A bent two-bone chain. Projecting the bend pole onto the hinge plane
// keeps the knees forward and elbows behind the wrists when turning.
function hinge(root:V,end:V,pole:V,upper:number,lower:number):V {
  const v=sub(end,root),length=Math.max(.001,len(v)),axis=mul(v,1/length)
  const a=(upper*upper-lower*lower+length*length)/(2*length)
  const bend=norm(sub(pole,mul(axis,dot(pole,axis))))
  return add(add(root,mul(axis,a)),mul(bend,Math.sqrt(Math.max(0,upper*upper-a*a))))
}

// Locomotion uses five alternating strikes. The feet interpolate in world
// space only while off the floor, so scrubbing preserves the contact points.
export function humanPose(s:Stage,id:Slot,time:number,duration:number){
  const t=Math.max(0,Math.min(time,duration)),act=s[id]??'idle'
  const maya=actorModel(s,id)==='maya',g=id==='pip'?1:-1
  const solo=actorModel(s,id==='pip'?'nori':'pip')==='hidden'
  const studio=s.setting==='studio',phase=g===1?.2:1.74
  const beat=t*1.71+phase
  const actionT=actorActionTime(s,id,t,duration),actionBeat=actionT*1.71+phase
  const speech=s.speaker===id||s.speaker==='both'
  const start=s.talkFrom??0,end=s.talkUntil??duration,word=t-start
  const speaking=speech&&end>start?smooth(word/.08)*smooth((end-t)/.12):0
  // Lips respond to the recorded envelope, but arms need time to lift
  // before a phrase and settle after it. Avoid snapping on short cues.
  const phrasing=speech&&end>start?smooth((word+.19)/.44)*smooth((end-t+.2)/.46):0
  const curve=s.speechCurve
  let vowel=bound(.42+.35*sin(word*24.8+phase)+.21*sin(word*38.4)+.17*cos(word*13.8))
  if(curve&&speaking>0){
    const f=bound(word/(end-start))*(curve.length-1),i=Math.floor(f)
    vowel=(parseInt(curve[i],16)*(1-f+i)+parseInt(curve[Math.ceil(f)],16)*(f-i))/15
  }
  const articulation=physicalArticulation(s,id,t,duration,vowel*speaking)
  const jaw=articulation?.jaw??vowel*speaking*speechStrength(s)
  const steps=act==='walk'?5*bound(actionT/Math.min(2.85,.94*duration)):5
  const motion=smooth(steps/.67)*smooth((5-steps)/1.16)
  const advance=steps<1?.5*steps**2:steps<4?steps-.5:4-.5*(5-steps)**2
  const heading=g*(solo?.075:.32),direction=g*(solo?.48:.925),mark=actorPlacement(s,id)
  function track(distance:number){
    const rest=(4-distance)*.344
    const x=(studio?(solo?0:-g*.785):-g*1.04)-rest*sin(direction)+mark.x
    const z=(studio?0:.157)-rest*cos(direction)+mark.z
    const yaw=direction+(heading-direction)*smooth((distance-2.45)/1.55)
    return at(origin,[x,0,z],yaw)
  }
  const base=track(advance)
  const gesture=smooth(actionT/Math.min(.78,duration*.4))*smooth((duration-actionT)/Math.min(.70,duration*.36))
  const fix=act==='fix'?gesture:0,worry=act==='worry'?gesture:0,joy=act==='cheer'?gesture:0
  const look=act==='look'&&(!studio||solo)?gesture:0,reach=act==='reach'?gesture:0
  const listen=act==='look'&&studio&&!solo?gesture:0
  const breath=sin(t*1.96+phase)+.19*sin(t*3.7)
  const stride=cos(steps*PI),sway=-motion*.039*sin(steps*PI)+(1-motion)*(.021*sin(beat*.74)+.009*cos(beat))
  const center:V=[sway,(maya?1.055:1.115)+.005*breath-.045*motion*stride**2-.108*fix-.024*worry-.038*reach-.024*joy*(1+sin(actionBeat*2.3)),-.042*fix]
  const pelvis=at(base,center,.093*stride*motion,0,.037*sin(steps*PI)*motion+.019*sin(beat*.74))
  const legs=sides.map(side=>{
    const hip=point(pelvis,[side*.111,0,0])
    const first=side===1?0:1
    const previous=first+Math.floor((steps-first)/2)*2
    const percent=smooth(steps-previous)
    const foot=(atStep:number)=>{
      const frame=track(Math.max(0,Math.min(4,atStep)))
      return point(frame,[side*.116,.095,.015*side])
    }
    const lift=sin(percent*PI)**2
    const ankle=add(mix(foot(previous-1),foot(previous+1),percent),[0,.133*lift,0])
    const turn=direction+(heading-direction)*smooth((Math.max(0,Math.min(4,previous-1+2*percent))-2.45)/1.55)
    const shoe=at(origin,ankle,turn+side*.083,lift*(.3-.48*percent))
    const long=maya?.493:.526
    const knee=hinge(hip,ankle,add(base.z,mul(base.x,side*.094)),long,long)
    return {hip,knee,shoe,lift,side}
  })
  const talkTurn=.052*sin(beat*1.4)*phrasing
  const torso=at(base,center,-stride*.134*motion+g*.171*listen+talkTurn+.023*sin(.62*beat),
    .018+.103*motion+.28*fix+.16*reach+.12*worry-.064*joy+.011*breath,
    -.041*motion*sin(PI*steps)+.018*cos(beat)-g*.081*fix)
  const height=(maya?.677:.723)+.011*breath
  const arms=sides.map(side=>{
    const active=side===g,up=act==='cheer'||act==='wave'&&!active
    const pointing=act==='point'&&active
    const lift=up?gesture:pointing?.42*gesture:0
    const shoulder:V=[side*((maya?.224:.244)-.019*lift),height-.113+.02*worry+.022*lift,.024*reach+.019*fix]
    const upper=maya?.36:.384,lower=maya?.313:.333
    // The arm swings opposite the advancing foot, with a slight elbow
    // bend on the forward swing and a relaxed backswing.
    const swing=stride*side*motion
    let wrist:V=[side*(maya?.303:.32),-.055+.019*sin(beat*1.2+side)+.0255*(swing+Math.sqrt(swing*swing+.01)),.082+.287*swing]
    // Sweep the wrist outside the body. A straight chord from the hip
    // to a raised hand would almost double the elbow back on itself.
    const extend=(goal:V,factor=gesture)=>{
      const arc=4*factor*(1-factor)
      wrist=add(mix(wrist,goal,factor),[side*(up?.133:.043)*arc,0,(up?.211:.069)*arc])
    }
    if(act==='cheer')extend([side*.515,height+.424+.068*sin(actionBeat*3.6+side),.139])
    else if(act==='wave'&&!active)extend([side*(.56+.071*sin(actionBeat*4)),height+.234,.244])
    else if(act==='reach')extend([side*.232,height-.228,.626])
    else if(act==='fix')extend([side*.152,height-.267+.068*sin(actionBeat*3.4+side),.497])
    else if(act==='worry')extend([side*.114,height-.192,.408])
    else if(pointing)extend([side*.738,height+.058,.383])
    else if(phrasing&&active)extend([side*.41,height-.24+.084*sin(beat*2.23),.393],phrasing*(1-motion)*(.73+.26*cos(beat*1.22)))
    // Ease into maximum reach. Both the distance and its derivative
    // meet the free-motion and fully extended regions continuously.
    const delta=sub(wrist,shoulder),distance=len(delta),limit=upper+lower-.012,soft=.026
    if(distance>limit-soft){
      const f=bound((limit+soft-distance)/(2*soft))
      wrist=add(shoulder,mul(delta,(limit-soft*f*f)/distance))
    }
    const elbow=hinge(shoulder,wrist,[side*.61,-.75,-1],upper,lower)
    // Unroll the palm gradually from the thigh towards the audience.
    // Keep this in the pose so a scrub and a live frame agree exactly.
    const fore=norm(sub(wrist,elbow))
    const goal:V=pointing?[side*.89,.25,.24]:up?[side*.35*sin(actionBeat*4.19),1,0]:fore
    const vector=norm(mix(fore,goal,.91*gesture))
    const roll=PI*(.084+(up?.416:pointing?.36:0)*gesture)
    const axis=norm(cross(vector,[-side*cos(roll),0,sin(roll)]))
    const rotate=(v:V)=>sub(point(torso,v),torso.p)
    const palm:Frame={p:point(torso,wrist),x:rotate(axis),y:rotate(vector),z:rotate(cross(axis,vector))}
    return {shoulder,elbow,wrist,side,up,active,pointing,palm}
  })
  const mood=s[`${id}Mood`]??'auto'
  const smile=mood==='happy'?1:mood==='calm'?.11:mood==='concerned'?-.52:.31+.59*joy-.78*worry-.23*fix
  const raised=mood==='concerned'?1:worry
  const offset=solo?.01:g*(.18-.20*look+.548*listen)
  const nod=.024*sin(beat*.9)+listen*(.024*sin(beat*2.1)+(maya?-.048:.046))+speaking*(.062*sin(beat*2.36)+jaw*.049)
  const head=at(torso,[0,height+.323,.027],offset+.076*sin(beat*.53)-.1*motion*g,
    -.024+nod-.274*look-.112*joy+.212*fix,.041*sin(beat*.61)+g*raised*.112)
  const blink=smooth(1-abs((t+phase+.09*sin(t*1.785))%3.63-2.81)/.123)
  return {base,pelvis,torso,legs,arms,height,head,blink,smile,raised,maya,g,beat,speaking,jaw,articulation,look,listen,fix,gesture}
}

type Pose=ReturnType<typeof humanPose>

function stitch(w:World,f:Frame,path:V[],r:number,c:number){
  for(let i=1;i<path.length;i++)w.rod(f,path[i-1],path[i],r,c,.25)
}
function hand(w:World,f:Frame,c:number,side:number,pointing:number,open:number){
  // Keep each short phalanx in the hand's frame. Slight overlap avoids
  // a hairline background seam when a pointing finger curls.
  const finger=(a:V,b:V,r:number)=>{
    const d=sub(b,a),y=norm(d),x=norm(cross(y,[1,0,0]))
    const rotate=(v:V)=>sub(point(f,v),f.p)
    const frame={p:point(f,mix(a,b,.5)),x:rotate(x),y:rotate(y),z:rotate(cross(x,y))}
    w.cyl(frame,O,r,len(d)+.005,c,.104,'bolt')
  }
  for(let i=0;i<4;i++){
    const bend=i===0?0:pointing,x=(i-1.5)*side*.022
    const y=[.166,.177,.17,.152][i]+(i===0?.023*pointing:0)
    const root:V=[x,.086,0],middle:V=[x*(1.07+.20*open),(.086+y)/2-.012*bend,.005]
    const tip:V=[x*(1.07+.48*open),y+(.104-y)*bend,.025+.016*bend-.02*open]
    finger(root,middle,.0117)
    finger(middle,tip,.0106)
    w.joint(f,tip,.0106,c,.15)
  }
  const thumb:V=[-side*(.064+.013*open),.092,.022+.013*pointing]
  finger([-side*.027,.038,0],thumb,.016)
  w.joint(f,thumb,.016,c,.115)
}

function dress(w:World,pose:Pose,c:number,dye:number,style?:Look){
  const {maya,base,pelvis,torso,height,legs,arms,gesture}=pose
  const trousers=style?{jeans:0x264772,slacks:0x493e46,shorts:0x305851}[style.bottom]:maya?0x263244:0x344150
  const shadow=tone(dye,.72),trim=maya?gold:cream
  const top=style?.top??(maya?'shirt':'hoodie'),bare=style?.bottom==='shorts'
  w.shadow(base,[.097,.006,-.079],.59,.41,.23)
  w.ball(pelvis,[0,.012,-.01],[.456,.248,.373],trousers,.13)
  for(const {hip,knee,shoe,lift} of legs){
    const ankle=shoe.p
    w.shadow(origin,[ankle[0],.009,ankle[2]+.046],.182,.226,.48-lift*.36)
    const cuff=garment(w,origin,hip,knee,ankle,'leg',bare?c:trousers)
    const length=len(sub(knee,ankle))
    if(bare)shorts(w,pelvis,hip,knee,trousers,tone(trousers,1.28))
    else if(style?.shoes!=='boots'&&style?.bottom!=='slacks'){
      w.cyl(cuff,[0,-length*.35,0],.078,.052,tone(trousers,style?1.49:1.24),.085)
    }
    if(style&&style.shoes!=='trainers'){
      footwear(w,style.shoes,shoe,cuff,length,shadow)
      continue
    }
    w.shape('sole',shoe,[0,-.064,.057],[.199,.061,.349],cream,.17)
    w.ball(shoe,[0,-.032,.057],[.192,.143,.34],shadow,.062)
    w.ball(shoe,[0,.006,-.004],[.169,.145,.193],shadow,.12)
    for(const z of [.096,.126,.155])w.rod(shoe,[-.048,.043-.16*(z-.096),z],[.048,.043-.16*(z-.096),z],.0078,cream)
  }
  w.cyl(torso,[0,height+.041,0],.099,.314,c,.12)
  w.shape('sweater',torso,[0,height*.46,0],[maya?.513:.565,height+.071,.388],dye,.101)
  w.ball(torso,[0,.009,0],[.437,.118,.352],shadow,.146)
  w.ball(torso,[0,height-.016,0],[.276,.064,.268],shadow,.124)
  if(top==='dress'){
    skirt(w,torso,pelvis,legs,dye,cream)
    w.shape('drum',torso,[0,.067,0],[.458,.057,.396],shadow,.108)
    w.box(torso,[0,.067,.197],[.084,.054,.023],gold,true,.129)
    w.box(torso,[0,.067,.208],[.061,.035,.011],shadow,true,.112)
    for(const side of sides){
      const collar=at(torso,[side*.067,height-.063,.131],0,.43,side*.62)
      w.ball(collar,O,[.104,.184,.047],cream,.215)
    }
    w.disc(torso,[0,height-.119,.179],.023,.014,gold,.176)
  }else if(top==='shirt'){
    // Folded collar and asymmetric hand-painted seam.
    for(const side of sides){
      const neck=at(torso,[side*.061,height-.074,.128],0,.49,side*.59)
      w.ball(neck,O,[.054,.192,.033],cream,.26)
      stitch(w,torso,[[side*.129,.128,.118],[side*.191,.203,.071]],.009,shadow)
    }
    stitch(w,torso,[[0,.054,.181],[0,.195,.168],[0,.312,.181],[0,.446,.188],[0,.562,.176]],.005,shadow)
    for(const [i,d] of [.142,.24,.338,.436,.534].entries()){
      w.disc(torso,[0,height-d,[.184,.203,.193,.185,.191][i]],.014,.013,gold,.28)
    }
  }else{
    // A thick hood, drawstrings and a kangaroo pocket.
    w.ball(torso,[0,height-.047,-.137],[.459,.253,.259],shadow)
    w.ball(torso,[0,height-.016,-.04],[.366,.104,.405],dye,.119)
    for(const i of sides) {
      const tip:V=[i*.079,height-.264-.026*i,.198]
      stitch(w,torso,[[i*.076,height-.008,.154],[i*.069,height-.125,.196],tip],.009,cream)
      w.joint(torso,tip,.014,cream,.11)
    }
    for(const side of sides)
      stitch(w,torso,[[.143*side,.117,.134],[side*.089,.209,.161],[0,.214,.175]],.006,tone(dye,.77))
  }
  for(const {shoulder,elbow,wrist,side,up,pointing,palm} of arms){
    const wristCuff=garment(w,torso,shoulder,elbow,wrist,top==='hoodie'?'long':'rolled',dye)
    const forearm=len(sub(elbow,wrist))
    if(top!=='hoodie'){
      w.shape('sleeve',wristCuff,[0,-forearm*.155,0],[.131,forearm*.485,.131],c,.087)
      w.cyl(wristCuff,[0,-forearm*.049,0],.082,.05,shadow,.11)
      w.cyl(wristCuff,[0,-forearm*.391,0],.056,.024,gold,.17)
    }else{
      w.cyl(wristCuff,[0,-forearm*.42,0],.069,.07,tone(dye,.87),.109)
      w.cyl(wristCuff,[0,-forearm*.365,0],.0698,.009,trim,.13)
    }
    palmSkin(w,palm,mul(wristCuff.y,-1),c)
    hand(w,palm,c,side,pointing?gesture:0,up?gesture:0)
  }
}

const hairColours={ink:0x251e2b,chestnut:0x683624,honey:0xbe772c,silver:0xb9b5b6}
function hair(w:World,h:Frame,maya:boolean,dye:number,beat:number,style?:Look){
  const dark=style?hairColours[style.hairColor]:maya?0x221921:0x36221e
  const warm=style?tone(dark,1.25):maya?0x38222a:0x573123
  const cut=style?.hair??(maya?'bun':'crop')
  if(cut==='shaved'){
    // Close cut follows the crown and falls away at the temples.
    w.ball(h,[0,.04,-.057],[.542,.56,.546],dark,.396)
    return
  }
  w.ball(h,[0,.044,-.085],[.521,.515,.411],dark,.46)
  w.ball(h,[0,.188,-.051],[.538,.309,.491],dark,.52)
  for(const side of sides){
    w.ball(at(h,[side*.219,.103,-.022],0,0,side*.147),O,[.08,.225,.288],dark,.45)
  }
  if(cut==='bob'){
    w.ball(h,[0,-.012,-.131],[.552,.574,.339],dark,.41)
    for(const side of sides){
      const curl=at(h,[side*.247,.02,.01],0,.05,.063*side+.022*sin(beat))
      w.ball(curl,O,[.132,.416,.33],dark,.453)
      w.ball(at(h,[side*.216,.15,.03],0,.08,side*.53),O,[.148,.284,.267],dark,.44)
      w.ball(curl,[0,-.17,-.045],[.137,.231,.296],dark,.432)
      w.ball(curl,[-side*.015,.044,.098],[.087,.36,.124],warm,.493)
    }
    for(const side of sides){
      const fringe=at(h,[side*.113,.194,.133],0,.109,side*.86)
      w.ball(fringe,O,[.156,.309,.17],dark,.478)
    }
  }else if(cut==='curls'){
    w.ball(h,[0,.128,-.058],[.613,.526,.534],dark,.411)
    for(let i=0;i<14;i++){
      const a=i*tau/14,r=.091+.011*sin(i*3.7),y=.127+.107*cos(a)+.018*sin(i*4.24)
      const lock=at(h,[.245*sin(a),y,.208*cos(a)-.032],0,0,a)
      w.ball(lock,O,[r*2,r*2.28,r*2],i%4?dark:warm,.472)
    }
    for(let i=0;i<9;i++){
      const a=i*tau/9
      w.joint(h,[.174*sin(a),.292+.026*cos(4*a),.153*cos(a)-.052],.099+.011*sin(3*a),i===4?warm:dark,.466)
    }
  }else if(cut==='bun'){
    const bun=at(h,[.028,.301,-.132],0,0,.091+.026*sin(beat))
    w.ball(bun,[0,.03,0],[.358,.351,.343],dark,.48)
    for(let i=0;i<10;i++){
      const a=tau*i/10
      w.ball(bun,[.138*cos(a),.079+.054*sin(3*a),.144*sin(a)],[.152,.173,.164],i%3?dark:warm,.56)
    }
    w.cyl(bun,[0,-.037,0],.186,.048,dye,.2)
    w.cyl(bun,[0,-.011,0],.186,.012,gold,.27)
    for(let i=-5;i<=5;i++){
      const a=i*.272
      w.joint(h,[.21*sin(a),.144+.077*cos(a)-.013*cos(i*1.9),.181*cos(a)-.021],.071+.017*sin(i*2.03),dark,.59)
    }
  }else{
    for(let i=-3;i<=3;i++){
      const sweep=at(h,[.058*i,.224+.029*cos(.57*i)-.007*i,.149-.011*i*i],0,.083,.89)
      w.ball(sweep,O,[.142,.245,.176],i===-2?warm:dark,.47)
    }
  }
}

function face(w:World,pose:Pose,c:number,dye:number,style?:Look){
  const {head:h,maya,beat,raised,look,fix,speaking,blink,jaw,articulation,g,listen}=pose
  // Appearance changes resting expression only. Blinks, mood and the
  // recorded speech envelope continue driving the same face.
  const smile=style&&pose.smile>0?style.mouth==='calm'?pose.smile*.35:
    Math.min(1,pose.smile+(style.mouth==='teeth'?.46:.24)):pose.smile
  const lashes=0x24171a,lip=maya?0x8e3131:tone(c,.64),inner=0x451b26
  // Scale the jaw below a fixed eye line to avoid a visible hinge seam.
  w.shape('face',h,[0,-.014*jaw,0],[.515,.559+.038*jaw,.496],c,.14)
  hair(w,h,maya,dye,beat,style)
  for(const side of sides){
    const ear=at(h,[side*.239,-.049,.002],side*.572)
    w.ball(ear,O,[.091,.129,.085],c,.189)
    w.ball(ear,[0,0,.036],[.051,.073,.019],tone(c,.793),.314)
    if(style?style.earrings==='gold':maya){
      w.joint(ear,[0,-.046,.042],.018,gold,.164)
      const swing=at(ear,[0,-.087,.04],0,0,.081*sin(beat*2.31+side))
      w.ball(swing,O,[.038,.071,.038],gold,.148)
      w.joint(swing,[0,-.022,.008],.019,dye,.128)
    }
    // Eye frames follow the curved facial surface. Scale lids and pupils
    // together when blinking, with a small independent gaze adjustment.
    const almond=style?.eyes==='almond',wide=style?.eyes==='wide'
    const eye=at(h,[side*.096,.002,.206],side*.375,-.049,almond?side*.119:0)
    const scale=wide?1.13:almond?1.06:1
    const open=(1-blink)*(1-.19*Math.max(smile,0)-.11*raised)*(almond?.785:wide?1.091:1)
    const lift=.043*open
    if(open>.105){
      const gaze=g*(.007*listen+.001+.003*sin(beat*.77)-.004*smooth((sin(beat*2.4)-.68)*3))-.011*side
      const pupil:V=[gaze,open*(-.004+.003*sin(beat)+.007*look-.008*fix),.029]
      w.ball(eye,O,[.119*scale,.089*open,.051],lashes,.28)
      w.ball(eye,[0,-.003,.004],[.111*scale,.079*open,.054],0xfff4df,.614)
      w.ball(eye,pupil,[.065,.066*open,.015],0x623824,.29)
      w.ball(eye,add(pupil,[0,.003*open,.006]),[.047,.056*open,.013],0x1b1215,.28)
      w.ball(eye,add(pupil,[-.009,.016*open,.013]),[.017,.019*open,.008],0xffffff,1)
      w.ball(eye,add(pupil,[.014,-.012*open,.013]),[.008,.007*open,.007],0xffdf9e,.84)
    }
    const lid:V[]=[]
    for(let j=-3;j<=3;j++)lid.push([j*.019*scale,lift*(1-j*j*.09)-.003+(j*side)*.001,.007+.006*(1-j*j/9)])
    stitch(w,eye,lid,.0057,lashes)
    if(maya)w.rod(eye,[side*.05,lift*.28,.009],[side*.069,lift*.38+.009,.005],.0048,lashes)
    const brow=at(eye,[0,.069+raised*.014+speaking*.006*sin(beat*3+side)+side*.004*sin(beat),.006],0,0,-side*(.047+.248*raised))
    const pigment=style?tone(hairColours[style.hairColor],style.hairColor==='ink'?1:.57):lashes
    if(style?.brows==='arched'){
      stitch(w,brow,[[-side*.055,-.005,-.002],[-side*.021,.006,.001],[side*.016,.012,.002],
        [side*.034,.009,0],[side*.055,-.004,-.003]],.0085,pigment)
    }else if(style?.brows==='straight'){
      w.ball(brow,O,[.116,.021,.018],pigment,.327)
    }else{
      w.ball(brow,[-side*.014,0,0],[.09,.019,.016],pigment,.314)
      w.rod(brow,[side*.019,0,0],[side*.054,-.009,-.003],.0067,pigment,.24)
    }
  }
  // A sloping nose bridge and the lower plane of the nose.
  const long=style?.nose==='long',broad=style?.nose==='broad'
  const tip=long?-.081:-.068,depth=long?.248:.235
  w.ball(at(h,[0,-.039,.218],0,long?-.384:-.241),O,[broad?.066:.049,long?.14:.108,long?.066:.056],c,.178)
  w.ball(h,[0,tip,depth],[broad?.108:long?.07:.081,broad?.054:.048,.059],tone(c,1.035),.215)
  for(const side of sides)w.ball(h,[side*(broad?.028:.017),tip-.013,depth+.017],[.012,.008,.007],tone(c,.48),.38)
  if(style){
    lips(w,h,smile,jaw,style.mouth,lip,maya?0xc26056:lip,articulation)
    return
  }
  const width=.063+.016*smile-jaw*.008-(articulation?.round??0)*.016+(articulation?.wide??0)*.012,hole=(.005+.025*jaw+.006*Math.max(0,smile))*(1-(articulation?.seal??0))
  const mouth=at(h,[0,-.14-.013*jaw,.214],0,.258)
  // The lip ribbons bend around the cheek plane. Their inner edge
  // encloses the oral cavity, so both corners stay closed while talking.
  const upper:V[]=[],lower:V[]=[]
  for(let i=-4;i<=4;i++){
    const r=i/4,x=r*width,curve=r*r*smile*.019
    const top=curve+hole*.31*(1-r*r),bottom=curve-hole*1.47*(1-r*r)
    const z=-.014*r*r
    upper.push([x,top,z])
    lower.push([x,bottom,z])
    if(abs(i)<4){
      w.ball(mouth,[x,(top+bottom)*.5,z-.001],[width*.49,top-bottom+.004,.012],inner,.62)
      if(hole>.009)w.ball(mouth,[x,top-.008,z+.002],[width*.534,.012*(1-.67*r*r),.009],cream,.514)
      if(jaw>.46&&abs(i)<2)w.ball(mouth,[x,bottom+.008,z+.002],[width*.45,.012,.005],0xbc5958,.29)
    }
  }
  stitch(w,mouth,lower,.0077,maya?0xc26056:lip)
  stitch(w,mouth,upper,.0063,lip)
}

// The teeth sit behind the upper lip and follow a single curved row.
// Reveal them through the moving lip opening, without a visibility switch
// at the start of a syllable. The tongue follows the lower jaw.
function lips(w:World,h:Frame,smile:number,jaw:number,mouth:Look['mouth'],lip:number,lowerLip:number,articulation?:Articulation){
  const f=at(h,[0,-.138-.013*jaw,.223],0,.286)
  const width=.062+.017*smile-jaw*.008-(articulation?.round??0)*.016+(articulation?.wide??0)*.012
  const reveal=mouth==='teeth'?.016:mouth==='smile'?.003:0
  const gap=(.003+.028*jaw+reveal*Math.max(0,smile))*(1-(articulation?.seal??0))
  const upper:V[]=[],lower:V[]=[]
  for(let i=-5;i<=5;i++){
    const r=i/5,x=width*r,y=.019*smile*r*r,z=-.014*r*r
    const opening=(1-r*r)*gap
    const top=y+.31*opening,bottom=y-1.47*opening
    upper.push([x,top,z+.004]);lower.push([x,bottom,z+.004])
    if(abs(i)===5)continue
    w.ball(f,[x,(top+bottom)*.5,z],[width*.395,top-bottom+.0035,.009],0x451b26,.52)
    const tooth=Math.min(.018,Math.max(0,top-bottom-.011)*.79)*(articulation?Math.min(1,articulation.teeth+.4):1)
    if(tooth>.0005){
      w.ball(f,[x,top-.0045-tooth/2,z+.0025],[width*.41,tooth,.007],cream,.561)
    }
    const tongue=.012*smooth((jaw-.4)*2.3)*(1-(articulation?.seal??0))
    if(tongue>.0005&&abs(i)<3){
      w.ball(f,[x,bottom+.005+tongue/2,z+.002],[width*.39,tongue,.007],0xbe5658,.28)
    }
  }
  stitch(w,f,lower,.0076,lowerLip)
  stitch(w,f,upper,.006,lip)
}
export function humanActor(w:World,s:Stage,id:Slot,t:number,duration:number){
  const pose=humanPose(s,id,t,duration)
  const skin=skinTones[s[`${id}Skin`]??(pose.maya?'deep':'warm')]
  const dye=outfits[s[`${id}Outfit`]??(pose.maya?'teal':'gold')]
  w.matte=true
  const style=s[`${id}Look`]
  dress(w,pose,skin,dye,style)
  face(w,pose,skin,dye,style)
  w.matte=false
}

const studioColours={
  day:['#badbde','#edf3e8','#adc6c5'],sunset:['#e4a17a','#ffe6be','#d59b86'],
  dusk:['#7b76af','#efb5bf','#8b7baa'],night:['#101c42','#436284','#19334f'],
}
export function studio(ctx:CanvasRenderingContext2D,w:number,h:number,s:Stage,c:Camera,world:World):Lights{
  const palette=s.palette??'day'
  const paper=studioColours[palette]
  const backdrop=ctx.createLinearGradient(0,0,0,h)
  backdrop.addColorStop(0,paper[0]);backdrop.addColorStop(.648,paper[1]);backdrop.addColorStop(1,paper[2])
  ctx.fillStyle=backdrop;ctx.fillRect(0,0,w,h)
  // Studio paper is a gradient, so there is no floor mesh to darken.
  // Project the flat contact discs onto it before either renderer draws the
  // cast. Their flattened axes follow camera angle and actor orientation.
  const shadows=world.batches.get('shadow')!
  for(let i=0;i<shadows.length;i+=16){
    const p:V=[shadows[i+3],shadows[i+7],shadows[i+11]]
    const mid=project(c,w,h,p)
    if(mid.z<.1||mid.y>h*1.3)continue
    const x=project(c,w,h,add(p,[shadows[i]*.5,shadows[i+4]*.5,shadows[i+8]*.5]))
    const z=project(c,w,h,add(p,[shadows[i+2]*.5,shadows[i+6]*.5,shadows[i+10]*.5]))
    ctx.save()
    ctx.transform(x.x-mid.x,x.y-mid.y,z.x-mid.x,z.y-mid.y,mid.x,mid.y)
    const shadow=ctx.createRadialGradient(0,0,0,0,0,1)
    shadow.addColorStop(0,'#141525')
    shadow.addColorStop(.52,'#14152583')
    shadow.addColorStop(1,'#14152500')
    ctx.fillStyle=shadow
    ctx.globalAlpha=-shadows[i+15]
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  shadows.length=0
  const sun:V=palette==='night'?[.94,.93,1.28]:palette==='day'?[1.16,1.11,1.078]:[1.34,.968,.756]
  const sky:V=palette==='night'?[.785,.88,1.289]:[1.08,1.091,1.135]
  return {sun,sky,lamp:[2.21,2.68,2.05],power:.49,mist:[.71,.8,.873]}
}
