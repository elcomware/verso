import {cos,norm,sin,smooth,sub,tau,type Frame,type V,type World} from '../stage3d/geometry.ts'
import type {Character} from '../characters/parts.ts'
import type {BodyPose} from './pose.ts'
import {cover,hand,shoes} from './limbs.ts'
import {fitted,pattern,shade,surface,type Section} from './pattern.ts'

// Metres above hip, lateral and depth radii, centre, front opening.
type Cut=[number,number,number,number,number]
const blazer:Cut[]=[
  [-.129,.191,.166,.006,.086],[-.123,.194,.169,.006,.084],[-.10,.192,.163,.005,.079],
  [-.045,.186,.152,.003,.068],[.005,.183,.143,0,.061],[.06,.172,.128,0,.05],
  [.135,.145,.113,0,.035],[.18,.142,.113,.001,.031],[.235,.15,.117,.003,.034],
  [.278,.16,.124,.005,.039],[.325,.174,.136,.01,.047],[.37,.176,.137,.009,.057],
  [.404,.175,.131,.004,.062],[.449,.183,.115,.001,.071],[.49,.215,.107,-.004,.072],
  [.515,.198,.093,-.006,.067],[.538,.137,.069,-.007,.063],[.549,.083,.062,-.006,.057]
]
const overshirt:Cut[]=[
  [-.069,.193,.162,.004,.079],[-.064,.195,.164,.004,.079],[-.019,.193,.152,.004,.074],
  [.017,.188,.147,.002,.07],[.099,.181,.137,.002,.063],[.172,.182,.136,0,.068],
  [.226,.19,.138,0,.074],[.28,.201,.141,0,.075],[.346,.211,.146,0,.08],
  [.39,.215,.143,-.003,.083],[.461,.218,.132,-.006,.085],[.493,.238,.12,-.007,.085],
  [.517,.223,.104,-.006,.079],[.534,.159,.088,-.004,.07],[.551,.096,.075,-.005,.065]
]
const fabrics={teal:0x1d483c,gold:0xbe7634,navy:0x293f69,coral:0xb94638}
const sides=[-1,1] as const

function jacket(w:World,torso:Frame,ada:boolean,dye:number,knit:boolean){
  const cut=ada?blazer:overshirt,key=ada?'ada':'eli'
  const dark=shade(dye,.63),rim=shade(dye,1.31)
  const front=(x:number,y:number):V=>{
    let i=1
    while(i<cut.length-1&&cut[i][0]<y)i++
    const a=cut[i-1],b=cut[i],t=(y-a[0])/(b[0]-a[0])
    const z=(c:Cut)=>c[3]+c[2]*Math.sqrt(Math.max(.014,1-(x/c[1])**2))
    return [x,y,(1-t)*z(a)+t*z(b)]
  }
  // Open-front jackets wrap round the back. A step reveals the trousers
  // and belt under the curved hem.
  const fabricAt=(u:number,j:number):V=>{
    const [y,rx,rz,z,gap]=cut[j]
    const edge=Math.asin(gap/rx),a=edge+(tau-2*edge)*u
    const fold=.0024*sin(13*a+y*9)*smooth((.45-y)/.24)
    return [(rx+fold)*sin(a),y,z+(rz+fold)*cos(a)]
  }
  w.skin(pattern('shell'+key,()=>surface(52,cut.length-1,false,fabricAt)),torso,dye)
  // A second layer of tailoring follows the very same sections as the
  // outer cloth. Its coordinates wrap from shoulder to shoulder behind.
  const back=(angle:number,height:number,lift:number):V=>{
    let j=1
    while(j<cut.length-1&&cut[j][0]<height)j++
    const a=cut[j-1],b=cut[j],t=(height-a[0])/(b[0]-a[0])
    const ring=(k:number)=>{
      const edge=Math.asin(cut[k][4]/cut[k][1])
      return fabricAt(.5+angle/(tau-2*edge),k)
    }
    const top=ring(j),bottom=ring(j-1)
    return [bottom[0]*(1-t)+top[0]*t-lift*sin(angle),height,bottom[2]*(1-t)+top[2]*t-lift*cos(angle)]
  }
  function facing(name:string,heights:number[],width:number,depth:number,color:number,sag=0,center=0){
    const sample=(u:number,j:number):V=>{
      const a=2*u-1,fall=sag*(1-a*a)*(heights.length===2?1:1-j/(heights.length-1))
      return back(center+width*a,heights[j]-fall,depth)
    }
    const n=width>1?32:4
    w.skin(pattern(name+key,()=>surface(n,heights.length-1,false,sample)),torso,color)
  }
  const yoke=ada?.397:.412
  facing('yoke',[yoke,.434,.459,.49,.512],1.54,.003,shade(dye,1.075),.012)
  facing('yoke-piping',[yoke-.003,yoke],1.54,.0045,dark,.012)
  if(ada){
    facing('waist',[.122,.127,.135,.156,.163],1.60,.006,shade(dye,1.23))
    facing('waist-low',[.119,.123],1.60,.0065,dark)
    facing('waist-high',[.162,.165],1.60,.0065,dark)
    facing('back-seam',[-.123,-.1,-.045,.005,.06,.135,.18,.235,.278,.325,.37,.385],.009,.002,shade(dye,.74))
    for(const side of sides){
      facing('dart'+side,[-.123,-.1,-.045,.005,.06,.135,.18,.235,.278,.325,.37,.385],.007,.002,shade(dye,.78),0,side*.84)
      facing('keeper'+side,[.113,.135,.171],.066,.009,shade(dye,.83),0,side*.68)
      const p=back(side*.45,.143,.009)
      w.disc(torso,p,.009,.006,0x171d1b,.17)
      w.disc(torso,[p[0],p[1],p[2]-.004],.005,.002,shade(dye,.81),.17)
    }
  }else{
    facing('back-hem',[-.057,-.054],1.53,.003,shade(dye,.78))
    for(const side of sides){
      facing('pleat'+side,[.327,.357,.385,.404],.036,.0035,shade(dye,.83),0,side*.98)
    }
  }
  const insert:Section[]=cut.filter(row=>row[0]>=(ada?.06:-.019)).map(([y,rx,rz,z])=>
    [y,rx-.013,rz-(ada?.014:.018),z+.001])
  insert.unshift([ada?.036:-.027,.105,.109,0])
  w.skin(fitted('insert'+key,insert,36),torso,knit?0xcfa878:0xf4e7cf)
  const collar=knit||ada,neckY=collar?.589:.548
  const fabric=knit?0xb88956:0xe9d8bb
  w.skin(fitted(collar?'high-neck':'crew-neck',[
    [.46,.107,.081,.009],[.504,.091,.085,.014],[.528,.081,.077,.01],
    [neckY-.009,.073,.07,.012],[neckY,.07,.068,.012],[neckY,.05,.042,.01]
  ],28),torso,fabric)
  if(w.height>=400){
    for(let i=0;i<34;i++){
      const a=tau*i/34
      w.rod(torso,[.079*sin(a),.53,.01+.077*cos(a)],
        [.072*sin(a),neckY-.004,.012+.069*cos(a)],.0014,shade(fabric,.89),.3)
    }
  }
  for(const side of sides){
    w.skin(pattern('facing'+key+side,()=>surface(5,cut.length-1,false,(u,j)=>{
      const [x,y,z]=fabricAt(side>0?0:1,j)
      const t=side>0?1-u:u
      const lining=y<.01?.105:.052
      return [x+side*(.024*t*t-.007*sin(Math.PI*t)),y,z-lining*t]
    })),torso,dark)
    function trim(a:V,b:V,r=.0016,color=dark){w.rod(torso,a,b,r,color,.15)}
    function panel(name:string,rungs:number[][],depth:number,color:number){
      // Reverse the width traversal on the other side so both pieces
      // have exterior normals and the same three-dimensional fit.
      const vertex=(u:number,j:number):V=>{
        const [y,x1,x2,dy=0]=rungs[j],t=side===1?u:1-u
        const p=front(side*(x1+(x2-x1)*t),y+dy*t)
        p[2]+=depth+.003*sin(Math.PI*t)
        return p
      }
      w.skin(pattern(key+name+side,()=>surface(8,rungs.length-1,false,vertex)),torso,color)
      // Wrap the return edges into the jacket. In profile a flat strip
      // would leave a sliver of background under the lapel or pocket.
      for(const edge of [0,1]){
        w.skin(pattern(key+name+side+'edge'+edge,()=>surface(1,rungs.length-1,false,(u,j)=>{
          const p=vertex(edge,j)
          p[2]-=(depth+.009)*(edge?u:1-u)
          return p
        })),torso,shade(color,.77))
      }
      for(let i=1;i<rungs.length;i++){
        trim(vertex(0,i-1),vertex(0,i))
        trim(vertex(1,i-1),vertex(1,i))
      }
    }
    function button(x:number,y:number,r:number,depth:number){
      const p=front(side*x,y)
      p[2]+=depth
      w.disc(torso,p,r,.006,0x151c19,.15)
      w.disc(torso,[p[0],p[1],p[2]+.0035],r*.74,.0025,shade(dye,.66),.21)
      if(w.height>460){
        for(const dx of sides)w.ball(torso,[p[0]+dx*.0028,p[1],p[2]+.005],[.0028,.0028,.001],0x11100e)
      }
    }
    if(ada){
      // Shoulder tabs curve over the shoulder into the back yoke.
      const tab=(u:number,j:number):V=>{
        const t=side>0?u:1-u,f=1-2*j/6
        const x=.105+.097*t+.01*f*f*(1-t)
        return [side*x,.552-.018*t-.015*t*t-.009*f*f,-.003+f*.027]
      }
      w.skin(pattern('tab'+side,()=>surface(8,6,false,tab)),torso,shade(dye,1.25))
      for(const j of [0,6])for(let i=1;i<=4;i++)trim(tab((i-1)/4,j),tab(i/4,j),.0019)
      w.cyl(torso,[side*.124,.549,-.003],.008,.004,0x142420,.24)
      panel('lapel',[[.208,.033,.035],[.281,.038,.067],[.326,.044,.094],[.37,.053,.118],
        [.408,.059,.146],[.43,.063,.155],[.457,.067,.111,-.009],[.499,.073,.084]],.009,rim)
      panel('collar',[[.444,.068,.079],[.466,.066,.146,-.018],[.49,.068,.12],[.527,.063,.095],[.545,.06,.073]],.012,shade(dye,1.17))
      panel('pocket',[[-.063,.091,.155,.037],[-.044,.088,.154,.037]],.005,shade(dye,.87))
      const a=front(side*.089,-.052),b=front(side*.155,-.015)
      a[2]+=.01;b[2]+=.01
      trim(a,b,.002)
      button(.068,.175,.011,.002)
      button(.08,.068,.011,.002)
    }else{
      panel('collar',[[.429,.09,.095],[.469,.077,.157],[.487,.076,.139],[.52,.072,.112],[.547,.066,.082]],.012,shade(dye,1.15))
      panel('field-pocket',[[.232,.114,.149],[.246,.092,.178],[.277,.091,.179],
        [.345,.092,.181],[.385,.092,.181]],.004,shade(dye,1.11))
      panel('flap',[[.323,.132,.14],[.341,.089,.183],[.376,.089,.183],[.383,.09,.182]],.011,shade(dye,1.23))
      button(.137,.348,.008,.015)
      if(side===-1)for(const y of [.025,.132,.24,.35,.431])button(y>.2?.085:.079,y,.007,.004)
      const a=front(side*.12,.033),b=front(side*.169,.157)
      a[2]+=.004;b[2]+=.004
      trim(a,b,.0045)
    }
  }
}

export function dress(world:World,pose:BodyPose,person:Character,skin:number):void{
  const ada=person.look.edition==='ada'
  const coat=fabrics[person.outfit]
  const cloth=person.look.bottom==='jeans'?0x304961:ada?0x272631:0x34343c
  const wasMatte=world.matte
  world.matte=true
  world.skin(fitted('neck'+ada,[
    [.464,.075,.068,.011],[.525,.061,.064,.012],[.58,ada?.048:.055,.055,.01],
    [.635,.057,.057,.013],[.657,.017,.02,.016]
  ]),pose.torso,skin)
  world.skin(fitted('trouser-seat'+ada,[
    [-.094,.108,.052],[-.084,.147,.073],[-.046,.159,.089],[-.009,.169,.111],
    [.025,.175,.122],[.076,.154,.11],[.078,.075,.068]
  ]),pose.torso,cloth)
  if(ada){
    world.skin(fitted('belt',[[.031,.174,.122],[.035,.174,.123],[.064,.166,.119],[.067,.163,.115]]),pose.torso,0x241e20)
    world.box(pose.torso,[0,.049,.124],[.043,.032,.006],0x765539,true)
    world.box(pose.torso,[0,.049,.127],[.033,.023,.005],0x282122,true)
  }
  jacket(world,pose.torso,ada,coat,person.look.top==='hoodie')
  const boots=person.look.shoes==='boots'
  for(const leg of pose.legs){
    cover(world,leg.hip,leg.knee,leg.shoe.p,pose.torso,ada,cloth,boots)
    shoes(world,leg.shoe,leg.knee,leg.side,skin,ada,boots)
  }
  for(const arm of pose.arms){
    cover(world,arm.shoulder,arm.elbow,arm.wrist,undefined,ada,coat)
    hand(world,arm.palm,norm(sub(arm.wrist,arm.elbow)),arm.side,skin,ada,arm.point)
  }
  world.matte=wasMatte
}
