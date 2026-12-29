import {add,at,cos,cross,dot,len,mix,mul,norm,O,origin,sin,smooth,sub,tau,type Frame,type V,type World} from '../stage3d/geometry.ts'
import {fitted,pattern,shade,surface,type Section} from './pattern.ts'

// Compress only the trouser sections under the jacket, in torso space.
// Fade the constraint through the hem to keep knee motion unrestricted.
function tuck(p:V,torso:Frame,ada:boolean):V{
  const d=sub(p,torso.p),y=dot(d,torso.y)
  const hem=ada?-.129:-.069
  if(y<hem-.12)return p
  const x=dot(d,torso.x),z=dot(d,torso.z)
  const taper=smooth((y+.04)/.16)
  const flare=smooth((-y-.035)/.09)
  const radius=Math.hypot(x/(.176-.023*taper+.006*flare),z/(.137-.026*taper+.011*flare))
  if(radius<=1)return p
  const shrink=(1-1/radius)*smooth((y-hem+.12)/.109)
  return sub(p,add(mul(torso.x,x*shrink),mul(torso.z,z*shrink)))
}

// One continuous garment spans each chain. A bevel follows the angle of
// the joint, compressing the inner fibres and stretching the outer ones.
export function cover(w:World,root:V,bend:V,end:V,leg:Frame|undefined,ada:boolean,dye:number,boots=false){
  const a=norm(sub(bend,root)),b=norm(sub(end,bend))
  const crossAxis=cross(a,b)
  const axis=norm(len(crossAxis)>.0001?crossAxis:cross(a,Math.abs(a[0])<.91?[1,0,0]:[0,0,1]))
  const inside=cross(axis,a)
  const theta=Math.atan2(len(crossAxis),dot(a,b))
  const half=Math.min(3.3,Math.tan(theta/2))
  const top=leg?(ada?.094:.099):(ada?.061:.072)
  const mid=leg?(ada?.062:.068):(ada?.045:.054)
  const bottom=leg?(ada?.054:.06):(ada?.038:.043)
  // Keep the hem inside the flared boot shaft, above the narrower ankle.
  const tip=add(end,mul(b,leg?(boots?-.088:ada?-.054:-.015):-.026))
  const rings:{center:V;direction:V;r:number;slide:V;fold:number}[]=[]
  function ring(center:V,angle:number,r:number,fold=0,slide:V=O){
    const direction=add(mul(inside,cos(angle)),mul(a,-sin(angle)))
    rings.push({center,direction,r,slide,fold})
  }
  for(let i=0;i<=4;i++){
    const phi=.035+i*(Math.PI/2-.035)/4
    ring(add(root,mul(a,-top*cos(phi)*(leg?1:.87))),0,top*sin(phi))
  }
  if(leg)ring(mix(root,bend,.13),0,top)
  ring(mix(root,bend,.24),0,top*.988)
  if(leg){
    ring(mix(root,bend,.33),0,top*.965)
    ring(mix(root,bend,.43),0,top*.933)
  }
  ring(mix(root,bend,.54),0,top*.64+mid*.36,leg?.004:.016)
  // Fillet the elbow or knee in its natural bend plane.
  const radius=Math.min(.044,mid*.85)
  const n=w.height<=320?4:7
  for(let i=0;i<=n;i++){
    const t=i/n,phi=theta*t
    const bevel=half<.0001?mul(a,2*t-1):
      add(mul(inside,(1-cos(phi))/half),mul(a,sin(phi)/half-1))
    ring(add(bend,mul(bevel,radius)),phi,mid*(1.06-.065*t),.054*sin(t*Math.PI),bevel)
  }
  for(const [t,scale,crease] of [[.28,1.01,.016],[.48,1.02,.017],[.78,.995,.009],[.875,1.03,.018],[.9,.98,.005],[.977,1,.003],[1,.975,0],[1,.13,0]]){
    ring(mix(bend,tip,t),theta,scale*(mid+(bottom-mid)*smooth(t)),crease)
  }
  w.skin(surface(w.height<=320?10:18,rings.length-1,true,(u,i)=>{
    const {center,direction,r,slide,fold}=rings[i]
    const x=sin(u*tau),z=-cos(u*tau)
    const rr=r*(1+fold*sin(3*u*tau+.78*i))
    const along=Math.max(x,0)*Math.max(0,half*r-radius*.38)
    const point:V=[
      center[0]+(direction[0]*x+axis[0]*z)*rr+along*slide[0],
      center[1]+(direction[1]*x+axis[1]*z)*rr+along*slide[1],
      center[2]+(direction[2]*x+axis[2]*z)*rr+along*slide[2],
    ]
    return leg?tuck(point,leg,ada):point
  }),origin,dye)
  const cuff:Frame={p:tip,x:cross(axis,b),y:b,z:mul(axis,-1)}
  const cuffDark=shade(dye,.67)
  w.cyl(cuff,[0,-.003,0],bottom*1.006,.004,cuffDark)
  if(!leg){
    w.cyl(cuff,[0,.008,0],bottom*.88,.028,0xe3d4bb,.13)
    w.cyl(cuff,[0,-.033,0],bottom*1.019,.0025,cuffDark)
    for(let i=0;i<3;i++){
      const angle=1.25
      w.joint(cuff,[bottom*sin(angle),-.012-i*.012,bottom*cos(angle)],.005,cuffDark,.25)
    }
  }
}

export function hand(w:World,palm:Frame,fore:V,side:number,skin:number,ada:boolean,pointing=0){
  // Palm +Y points along the fingers. Blend the wrist from the forearm
  // into the palm so the heel of the hand follows the cuff through flexion.
  const d:V=[dot(fore,palm.x),dot(fore,palm.y),dot(fore,palm.z)]
  const size=ada?.93:1
  const f={...palm,x:mul(palm.x,size),y:mul(palm.y,size),z:mul(palm.z,size)}
  const wrist:Section[]=[[-.043,.021,.017],[-.025,.031,.024],[0,.029,.022],[.025,.036,.021],[.055,.043,.019],[.081,.042,.015],[.094,.037,.011],[.098,.035,.004]]
  w.skin(surface(12,wrist.length-1,true,(u,i)=>{
    const [y,x,z]=wrist[i],loc=mix(mul(d,y),[0,y,0],smooth((y+.04)/.065))
    return add(loc,[x*sin(tau*u),0,z*cos(tau*u)])
  }),f,skin)
  const stamp=side<0?'l':'r'
  for(let i=0;i<4;i++){
    const x=(i-1.5)*side*.019
    const h=[.077,.085,.079,.064][i],r=[.0105,.0105,.0099,.0087][i]
    // Curl the three phalanges in sequence. Keep the index extended
    // through a pointing action, then relax back into the resting pose.
    const flex=.21+.084*i
    const angle=(t:number)=>flex*(1-pointing)*(.35+.85*t)+(i?1:0)*pointing*(1.39+1.91*smooth((t-.25)/.58))
    const phalanges=[[-.13,.69],[0,1],[.2,.97],[.41,.95],[.53,.9],[.67,.86],[.82,.82],[.93,.8],[.985,.55],[1,.12]]
    let y=.081,z=0
    const path=phalanges.map(([t,scale],j)=>{
      if(j){
        const prev=phalanges[j-1][0],a=angle((prev+t)/2)
        y+=h*(t-prev)*cos(a)
        z+=h*(t-prev)*sin(a)
      }
      return {y,z,dx:x*(1+.14*t*(1-pointing)),tilt:angle(t),radius:r*scale}
    })
    const build=()=>surface(8,path.length-1,true,(u,j)=>{
      const {y,z,dx,tilt,radius}=path[j],depth=radius*cos(u*tau)
      return [dx+radius*sin(u*tau),y-depth*sin(tilt),z+depth*cos(tilt)]
    })
    w.skin(pointing?build():pattern('finger'+stamp+i,build),f,skin)
    if(w.height>440){
      const {dx,y,z,tilt,radius}=path[7]
      w.ball(at(f,[dx,y+radius*sin(tilt),z-radius*cos(tilt)],0,tilt),O,[.01,.012,.002],shade(skin,1.1),.24)
    }
  }
  w.skin(fitted('thumb'+stamp,[
    [.012,.008,.009,.002,-side*.021],[.027,.017,.019,.006,-side*.025],
    [.042,.016,.018,.013,-side*.036],[.063,.013,.014,.022,-side*.047],
    [.084,.011,.012,.032,-side*.049],[.094,.009,.01,.038,-side*.047],[.099,.003,.003,.039,-side*.044]
  ],10),f,skin)
}

export function shoes(w:World,shoe:Frame,knee:V,side:number,skin:number,ada:boolean,boots:boolean){
  const trainer=!ada&&!boots
  const leather=boots?0x583426:trainer?0xf5ebd9:0x312624
  const sole=trainer?0xc5bba7:0x171516
  const welt=trainer?0xfdf4df:boots?0x8f6044:0x48372b
  const f=ada?{...shoe,x:mul(shoe.x,.95),z:mul(shoe.z,.92)}:shoe
  // The shin and shoe can point in different directions during heel lift.
  // Carry the ankle inside the trouser leg, not vertically through its side.
  const up=norm(sub(knee,shoe.p))
  const lateral=norm(cross(up,shoe.z))
  const ankle:Frame={p:shoe.p,x:lateral,y:up,z:cross(lateral,up)}
  w.skin(fitted('ankle',[
    [-.025,.027,.031],[-.005,.036,.04],[.037,.032,.034],[.085,.035,.039]
  ],16),ankle,ada?skin:0x322e2a)
  const heel=trainer?-.052:-.062
  // A shoe last with a narrow heel and broader toe box.
  function last(name:string,profile:Section[]){
    return pattern('last'+name+(trainer?1:0),()=>surface(24,profile.length-1,true,(u,row)=>{
      const [y,width,depth,offset=0]=profile[row],a=u*tau
      return [width*sin(a)*(1+.17*cos(a)),y,offset+depth*cos(a)]
    }))
  }
  w.skin(last('sole',[[-.083,.002,.002,.062],[-.083,.054,.123,.062],[-.079,.059,.131,.062],
    [heel,.059,.131,.062],[heel,.01,.03,.062]]),f,sole)
  w.skin(last('welt',[[heel-.013,.058,.131,.062],[heel-.01,.061,.134,.062],
    [heel,.06,.131,.062],[heel+.002,.056,.126,.062]]),f,welt)
  w.skin(last('shoe',[[heel,.057,.13,.062],[heel+.011,.058,.129,.062],
    [-.029,.056,.119,.055],[-.017,.052,.08,.024],[.005,.046,.055,.001],
    [.011,.041,.046,-.002],[.011,.02,.026,0]]),f,leather)
  if(boots){
    w.skin(fitted('boot',[[-.02,.043,.052],[.005,.045,.054],[.022,.05,.055],[.096,.062,.064],[.11,.066,.069],[.112,.048,.056]]),ankle,leather)
    w.cyl(ankle,[0,.106,0],.069,.008,welt)
  }
  if(trainer||boots){
    for(let i=0;i<5;i++){
      const y=-.017+i*.005,z=.112-.012*i
      w.rod(f,[-.029,y,z],[.029,y+.004,z-.006],.0036,trainer?0xfdf4e6:0x2f1a16,.16)
    }
    w.rod(f,[side*.057,-.039,.062],[side*.045,-.004,.007],.003,welt)
  }else{
    w.box(at(f,[0,-.013,.087],0,.33),O,[.088,.011,.031],welt,true)
    w.rod(f,[-.026,-.005,.088],[.026,-.005,.088],.0022,0xbb9453,.23)
  }
}
