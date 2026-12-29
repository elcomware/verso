import { at,cos,O,origin as root,PI,rand,sin,smooth,tau,type Frame,type V,type World } from './geometry'
import { brass,coal,iron,ivory,steel } from './rig'
import type {Stage} from './validateStage'

const rust=0xb74727,teal=0x166869,wood=0x925632
export function cog(w:World,f:Frame,r:number,count:number,accent=brass,broken=false){
  w.disc(f,O,r*.91,r*.251,accent)
  w.disc(f,[0,0,r*.125],r*.751,r*.052,0x9b572e)
  w.disc(f,[0,0,r*.15],r*.664,r*.038,accent)
  for(let i=0;i<count;i++){
    if(broken&&i===2)continue
    const p=at(f,O,0,0,tau*i/count)
    w.box(p,[0,r*.935,0],[r*2.94/count,r*.224,r*.218],accent)
  }
  for(let i=0;i<6;i++){
    const p=at(f,O,0,0,i*PI/3)
    w.disc(p,[0,r*.456,r*.175],.152*r,.029*r,iron)
    w.disc(p,[0,r*.823,r*.127],.03*r,.019*r,ivory)
  }
  w.disc(f,[0,0,r*.18],.257*r,.148*r,iron)
  w.disc(f,[0,0,r*.243],.165*r,.095*r,steel)
  w.box(f,[0,0,.303*r],[.171*r,.078*r,.037*r],coal)
}
export function beaconPower(s:Stage,t:number,d:number){
  if(s.light==='on')return 1
  if(s.light==='ignite'){
    const u=smooth((t/d-.28)*3.5)
    return u+.58*Math.exp(-(((u-.75)*6)**2))
  }
  if(s.light==='flicker')return (.42+.27*sin(t*12)+.17*cos(t*18))*(.27+.73*smooth((sin(t*5)+.6)*2))
  return 0
}
export function gearPosition(s:Stage,t:number,d:number):V{
  const p=t/d
  if(s.gear==='fallen')return [0,.44,.852]
  if(s.gear==='lift'){
    const u=smooth((p-.09)*1.26)
    return [0,.44+.656*u,.852-.623*u]
  }
  if(s.gear==='fall'){
    const dt=Math.max(0,t-Math.min(.66,d*.21))
    const bounce=(time:number,speed:number)=>Math.max(0,time*speed-4.905*time*time)
    const y=Math.max(0,.656-4.905*dt*dt)+bounce(dt-.366,1.95)+bounce(dt-.764,.85)
    return [0,.44+y,.229+.623*smooth(dt/.82)]
  }
  return [0,1.096,.229]
}
export function lamp(w:World,f:Frame,power:number,r=.47){
  const lamp=power>.27?0xffce6b:0x7fb5b0
  const q=power*.88+.08
  for(const i of [-1,1]){
    w.cyl(f,[0,.532*i,0],r*1.12,.126,iron)
    w.cyl(f,[0,.471*i,0],r*1.15,.045,brass)
    w.cyl(f,[0,.606*i,0],r*.89,.054,teal)
  }
  w.cyl(f,O,r*.857,.935,lamp,q)
  for(let i=-5;i<=5;i++){
    const p=i/5
    w.cyl(f,[0,i*.081,0],r*(.9+.084*cos(p*PI/2)),.051,lamp,q+.16)
    w.cyl(f,[0,i*.081+.029,0],r*(.9+.084*cos(p*PI/2)),.012,power>.2?ivory:0xc7efdf,q)
  }
  for(let i=0;i<6;i++){
    const g=at(f,O,PI/6+tau*i/6)
    w.cyl(g,[0,0,r*1.035],.023,.992,iron)
    w.cyl(g,[0,-.428,r*1.035],.041,.051,brass)
  }
  w.glow(f,[0,0,r],r*2.7,'#ffbb47',power*.64)
  w.glow(f,[0,0,r],r*1.09,'#ffef9a',power*.77)
}
function pennant(w:World,f:Frame,t:number,wind:number){
  let p=f
  for(let i=0;i<9;i++){
    p=at(p,O,(.07+wind*.22)*sin(i*.71-t*6),0,wind*.113*cos(i*.63-t*4))
    w.box(p,[.072,0,0],[.146,(1-i/9)*.472,.037],i===2?ivory:rust)
    p=at(p,[.144,0,0])
  }
}
function railing(w:World,y:number,z:number){
  for(let n=-6;n<=6;n++){
    const x=n*1.207
    w.cyl(root,[x,y+.493,z],.036,.986,iron)
    w.cyl(root,[x,y+.085,z],.071,.17,brass)
    w.joint(root,[x,y+.967,z],.067,brass)
  }
  for(const k of [.475,.96])w.rod(root,[-7.25,y+k,z],[7.25,y+k,z],k>.5?.053:.029,k>.5?brass:iron)
}
function crate(w:World,f:Frame){
  w.box(f,[0,.34,0],[.93,.68,.719],wood)
  for(let i=0;i<4;i++)w.box(f,[0,.085+i*.166,.36],[.872,.145,.024],i%2?0xb17442:0xa76534)
  for(const side of [-1,1]){
    w.box(f,[.323*side,.34,0],[.071,.7,.78],iron)
    for(const y of [.062,.592])w.disc(f,[.323*side,y,.396],.019,.018,brass)
  }
  w.box(f,[0,.353,.393],[.298,.179,.021],ivory)
  for(let j=0;j<3;j++)w.box(f,[0,.378-.038*j,.405],[.168-j*.034,.012,.005],wood)
}
function tools(w:World,side:number,t:number){
  const f=at(root,[side*3.13,0,-1.21],-.101*side)
  w.shadow(f,[0,.012,.11],1.53,.76,.46)
  if(side===-1){
    crate(w,f)
    crate(w,at(f,[.07,.706,-.09],.15))
    crate(w,at(f,[.65,0,.63],-.19))
    const spool=at(f,[.677,.709,.635])
    w.cyl(spool,[0,.193,0],.186,.306,brass)
    for(let j=0;j<8;j++)w.cyl(spool,[0,.042+j*.041,0],.201,.031,0xc87536)
    for(const j of [0,.36])w.cyl(spool,[0,.025+j,0],.267,.053,teal)
  }else{
    w.box(f,[0,.472,0],[1.8,.944,.86],teal,true)
    w.box(f,[0,.99,0],[1.924,.12,.986],wood)
    for(let j=0;j<4;j++){
      w.box(f,[0,.132+j*.219,.434],[1.63,.193,.052],iron)
      w.box(f,[0,.132+j*.219,.481],[.422,.048,.052],brass)
    }
    cog(w,at(f,[.072,1.38,0],0,-.14,-.24*t),.306,13)
    w.cyl(f,[-.61,1.201,.145],.139,.301,ivory)
    w.cyl(f,[-.61,1.353,.145],.113,.009,0x6b2915)
    w.cyl(f,[-.61,1.176,.145],.143,.047,teal)
    for(let i=0;i<9;i++){
      const a=PI*i/9,b=a+PI/9
      w.rod(f,[-.743-.097*sin(a),1.207+.088*cos(a),.145],[-.743-.097*sin(b),1.207+.088*cos(b),.145],.024,ivory)
    }
    w.cyl(f,[.583,1.174,0],.135,.259,brass)
    for(let i=-2;i<=2;i++)w.rod(f,[.583,1.11,0],[.583+i*.12,1.61+.08*cos(i*2),.055*i],.024,i===0?steel:iron)
  }
}
export function room(w:World,s:Stage,t:number,d:number,power:number){
  const outdoor=s.setting==='deck',tower=s.setting==='lantern',wind=s.wind??.25
  const speed=s.gear==='turning'?t*1.018:0
  for(let i=-7;i<15;i++){
    const z=i*.427
    w.box(root,[0,-.095,z],[16,.19,.423],(outdoor?[0x9c6b4d,0x97644b,0xab7651]:[0x865135,0x92593e,0x865439])[((i%3)+3)%3])
    if(i<10)for(let j=-2;j<=2;j++){
      const x=j*2.2+(i%2)*.712
      w.box(root,[x,.002,z],[.009,.004,.417],0x552d21)
      w.cyl(root,[x+.063,.005,z+.133],.018,.01,0x483535,0,'bolt')
    }
  }
  railing(w,0,-2.91)
  if(outdoor){
    const boat=at(root,[7.32-t*.394,-.43+.081*sin(t*1.7),-13.2],-.2+.173*sin(t*.31),0,.025*sin(t*2.81))
    w.box(boat,[0,.161,0],[3.44,.322,1.121],rust,true)
    w.box(boat,[-.069,.39,0],[3.652,.291,1.173],ivory,true)
    w.box(boat,[.207,.682,0],[2.681,.333,.92],iron,true)
    w.box(boat,[.207,.881,0],[2.754,.089,1.083],ivory)
    for(let i=0;i<8;i++)w.box(boat,[-.946+i*.311,.676,.47],[.204,.157,.063],0xffe2a7,true,.95)
    w.box(boat,[-.66,1.074,0],[.79,.287,.896],ivory)
    w.box(boat,[-.66,1.121,.45],[.644,.141,.021],teal)
    w.cyl(boat,[.481,1.171,0],.208,.501,rust)
    w.cyl(boat,[.481,1.383,0],.218,.133,iron)
    w.cyl(boat,[-.631,1.497,0],.019,.54,coal)
    w.joint(boat,[-.631,1.779,0],.048,0xffee99,1)
    w.glow(boat,[-.631,1.779,0],.39,'#ffbf66',.64)
    for(let i=0;i<18;i++)w.ball(boat,[1.92+rand(i)*2.8,.016,rand(i+5)*1.7-.69],[.532,.049,.111],0xa0c8d0,.48)
  }
  for(const side of [-1,1]){
    if(!outdoor)tools(w,side,t)
    const p=at(root,[side*(outdoor?3.7:2.51),0,-2.497])
    w.cyl(p,[0,2.047,0],outdoor?.071:.149,4.094,iron)
    for(const h of [.19,1.16,2.94,3.84]){
      w.cyl(p,[0,h,0],outdoor?.093:.201,.097,brass)
      w.cyl(p,[0,h+.054,0],outdoor?.084:.177,.032,steel)
    }
    if(outdoor){
      pennant(w,at(p,[.068,3.668,0]),t+side,wind)
      w.rod(p,[0,3.936,0],[-1.57*side,0,-.21],.016,ivory)
      crate(w,at(root,[side*2.94,0,-1.166],.212*side))
      w.joint(p,[0,4.114,0],.115,brass)
    }else{
      w.box(p,[side*2.131,2.03,-.159],[4.31,4.07,.283],0x1c5358)
      for(let j=0;j<5;j++)w.box(p,[side*(.314+j*.694),2.021,.019],[.673,4.05,.072],j%2?0x245e63:0x245459)
      w.rod(p,[0,2.649,0],[-1.294*side,4.023,0],.089,iron)
      for(const j of [0,1]){
        const x=side*(.458+j*.342)
        w.cyl(p,[x,1.963,.229],.083,3.93,0xba5b31)
        for(let k=0;k<5;k++)w.cyl(p,[x,.475+k*.78,.229],.109,.061,brass)
      }
      if(side===1){
        cog(w,at(p,[1.728,2.495,.189],0,0,speed*.31),.726,18)
        cog(w,at(p,[1.012,3.362,.183],0,0,-speed*.5),.416,11,steel)
      }else{
        w.disc(p,[-1.714,2.546,.162],.717,.189,iron)
        w.disc(p,[-1.714,2.546,.281],.637,.095,brass)
        w.disc(p,[-1.714,2.546,.345],.557,.054,0x488c96)
        for(let i=0;i<8;i++)w.disc(p,[-1.714+.677*cos(i*PI/4),2.546+.677*sin(i*PI/4),.275],.026,.057,steel)
      }
    }
  }
  if(!outdoor){
    const ladder=at(root,[-2.011,0,-1.41],-.14,-.28)
    for(const n of [-1,1])w.cyl(ladder,[.301*n,1.58,0],.042,3.18,wood)
    for(let j=0;j<9;j++)w.rod(ladder,[-.3,.219+.327*j,0],[.3,.219+.327*j,0],.035,brass)
    w.box(root,[0,.374,-2.867],[15,.748,.219],teal)
    w.box(root,[0,3.982,-2.428],[15,.42,.717],iron)
    w.box(root,[0,3.759,-2.427],[15,.074,.754],brass)
    for(let i=-3;i<=3;i++){
      w.box(root,[i*.988,4.119,-.4],[.114,.187,6.943],iron)
      if(i%2)w.rod(root,[i*1.264,.735,-2.812],[i*1.264,3.895,-2.812],.031,teal)
    }
    for(let j=0;j<10;j++){
      const x=-2.82+j*.625
      const y=3.237+.066*x*x
      const f=at(root,[x,y,-1.935],0,0,-x*.012+wind*.121*sin(t*4+j*.63))
      w.rod(root,[x,y,-1.935],[x+.629,3.237+.066*(x+.625)**2,-1.935],.012,coal)
      w.cyl(f,[0,-.066,0],.026,.138,iron)
      w.joint(f,[0,-.162,0],.076,0xffd77e,1.16)
      w.glow(f,[0,-.166,0],.324,'#ffbe64',.45)
    }
  }
  const y=tower?2.318:2.151,f=at(root,[0,0,-.944])
  w.shadow(f,[.077,.009,-.077],1.133,.753,.38)
  w.cyl(f,[0,.128,0],.635,.249,iron)
  w.cyl(f,[0,.331,0],.501,.224,teal)
  w.cyl(f,[0,.923,0],.424,1.223,iron)
  for(let i=0;i<5;i++)w.cyl(f,[0,.364+i*.27,0],.443,.046,i%2?teal:brass)
  if(tower)for(let j=0;j<9;j++)w.cyl(f,[0,1.61+.074*j,0],.481,.063,j%2?brass:teal)
  lamp(w,at(f,[0,y,0],speed*.45),power,tower?.623:.455)
  w.cyl(f,[0,y+.694,0],tower?.764:.593,.203,0x9a3a28,0,'taper')
  w.cyl(f,[0,y+.869,0],.113,.218,brass)
  w.joint(f,[0,y+1.001,0],.082,brass)
  w.box(root,[0,.311,-.106],[.782,.615,.53],teal,true)
  w.box(root,[0,.11,-.106],[.891,.13,.574],iron,true)
  w.disc(root,[0,1.089,-.107],.146,.636,steel)
  const wheel=gearPosition(s,t,d)
  const loose=s.gear==='fall'||s.gear==='fallen'
  if(s.gear==='stuck'||loose){
    w.box(at(root,[.53,.032,.702],.42),O,[.11,.064,.13],brass,true)
    w.shadow(root,[.54,.01,.699],.144,.128,.4)
  }
  for(const side of [-1,1]){
    const p=at(root,[.284*side,.544,.192],0,0,-speed*2+side*.132)
    cog(w,p,.207,10,side>0?steel:brass)
  }
  w.shadow(root,[wheel[0],.01,wheel[2]-.018],.59,.222,.46)
  cog(w,at(root,wheel,0,s.gear==='fall'?sin(t*4.36)*.119:0,speed+(s.gear==='fall'?Math.min(1.55,t)*3.6:s.gear==='fallen'?5.58:0)),.423,15,brass,loose||s.gear==='stuck')
  if(s.gear==='turning'||s.light==='ignite')for(let j=0;j<16;j++){
    const u=(t*1.7+rand(j))%1
    const p:V=[(rand(j+55)-.5)*u*1.5,.917+u*(1.2+rand(j+5))-2*u*u,.334+rand(j+1)*.114]
    w.joint(root,p,.012*(1-u),0xffce77,1.21)
    w.glow(root,p,.09,'#ff9835',.72*(1-u))
  }
}

export function coast(w:World,s:Stage,t:number,power:number){
  const wind=s.wind??.25
  for(let i=0;i<38;i++){
    const a=i*tau/38,r=2.52+.531*sin(a*6)+.561*rand(i)
    const base=at(root,[cos(a)*r*1.45,.021,sin(a)*r],a*3.1,.39*rand(i),-.47*rand(i))
    w.shape('rock',base,O,[1.55+rand(i),1.05+1.506*rand(i*2),1.91],i%3===0?0x283f4c:0x38545d)
    const foam=r+1.12+.1*sin(t*1.7+i*.63)
    w.ball(root,[cos(a)*foam*1.39,-.239,sin(a)*foam],[.84+.1*sin(i+t),.061,.296],0x81b7ba,.13)
  }
  w.shape('drum',root,[0,.491,0],[7.59,1.123,5.94],0x455967)
  w.shape('drum',root,[0,1.071,0],[7.42,.163,5.8],0x758050)
  const tower=at(root,[0,1.151,-.164])
  w.shadow(root,[.45,1.16,-.29],2.45,1.82,.48)
  w.cyl(tower,[0,.14,0],1.383,.28,coal)
  w.cyl(tower,[0,2.842,0],1.231,5.416,ivory,0,'taper')
  for(const j of [0,1]){
    const y=1.369+j*2.09
    w.cyl(tower,[0,y,0],1.231-.054*(y-.51)+.026,.927,rust)
  }
  for(let i=0;i<6;i++){
    const f=at(tower,[0,1.12+i*.689,0],i*1.553)
    w.box(f,[0,0,1.175-i*.037],[.419,.602,.153],iron,true)
    w.box(f,[0,0,1.262-i*.037],[.317,.444,.035],0xffba6b,false,1)
  }
  for(const y of [5.29,5.451])w.cyl(tower,[0,y,0],1.385,.139,iron)
  lamp(w,at(tower,[0,6.321,0],t*.438),power,.817)
  for(let j=0;j<18;j++){
    const a=tau*j/18,d=tau*(j+1)/18
    w.cyl(tower,[1.294*cos(a),5.797,1.294*sin(a)],.023,.583,iron)
    w.rod(tower,[1.294*cos(a),6.078,1.294*sin(a)],[1.294*cos(d),6.078,1.294*sin(d)],.028,brass)
  }
  w.cyl(tower,[0,7.38,0],1.223,.879,rust,0,'cone')
  w.cyl(tower,[0,7.921,0],.046,1.132,brass)
  pennant(w,at(tower,[.052,8.284,0]),t,wind)
  const house=at(root,[-2.043,1.149,.29],.27)
  w.shadow(house,[.2,.014,-.17],1.76,1.18,.41)
  w.box(house,[0,.573,0],[1.941,1.146,1.533],0xd6995e)
  for(const i of [-1,1]){
    w.box(at(house,[i*.514,1.393,0],0,0,i*-.469),O,[1.248,.112,1.977],rust)
    w.box(house,[i*.562,.574,.78],[.448,.552,.09],iron)
    w.box(house,[i*.562,.574,.84],[.354,.466,.025],0xffbe59,false,.92)
  }
  w.box(house,[0,.53,.782],[.414,1.06,.082],teal)
  for(let i=0;i<13;i++){
    const p=at(root,[1.54+i*.272,1.197,.716])
    w.box(p,O,[.263,.104,1.084],wood)
    if(i%3===0)for(const side of [-1,1])w.cyl(p,[0,-.283,side*.492],.052,1.71,iron)
  }
}
