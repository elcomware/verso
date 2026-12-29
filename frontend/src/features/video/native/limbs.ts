import {sole as contact,shoeDepth} from './sole.ts'
import {drawNotebook,handScale,notebook,notebookThumb} from './grip.ts'
import {add,at,cos,cross,dot,len,mix,mul,norm,O,origin,sin,smooth,sub,tau,type Frame,type V,type World} from '../stage3d/geometry.ts'
import {fitted,pattern,shade,surface,type Section} from './pattern.ts'

// Compress only the trouser sections under the jacket, in torso space.
// Fade the constraint through the hem to keep knee motion unrestricted.
function tuck(p:V,torso:Frame,narrow:boolean):V{
  const d=sub(p,torso.p),y=dot(d,torso.y)
  const hem=narrow?-.129:-.069
  if(y<hem-.12)return p
  const x=dot(d,torso.x),z=dot(d,torso.z)
  const taper=smooth((y+.04)/.16)
  const flare=smooth((-y-.035)/.09)
  const radius=Math.hypot(x/(.175-.023*taper+.006*flare),z/(.118-.012*taper+.023*flare))
  if(radius<=1)return p
  const shrink=(1-1/radius)*smooth((y-hem+.12)/.109)
  return sub(p,add(mul(torso.x,x*shrink),mul(torso.z,z*shrink)))
}

// One continuous swept garment spans each chain. Ring positions follow the
// bend plane, with slack accumulating along the compressed side of a joint.
export function cover(w:World,root:V,bend:V,end:V,leg:Frame|undefined,narrow:boolean,dye:number,boots=false,side=1,torso=leg){
  const a=norm(sub(bend,root)),b=norm(sub(end,bend))
  const crossAxis=cross(a,b)
  const axis=norm(len(crossAxis)>.0001?crossAxis:cross(a,Math.abs(a[0])<.91?[1,0,0]:[0,0,1]))
  const inside=cross(axis,a)
  const theta=Math.atan2(len(crossAxis),dot(a,b))
  const half=Math.min(3.3,Math.tan(theta/2))
  // Transport the grain from the shoulder or hip. Near a straight arm
  // the elbow plane can turn by almost half a radian between samples.
  const grain=torso?Math.atan2(dot(torso.z,axis),dot(torso.z,inside)):0
  const top=leg?(narrow?.094:.100):(narrow?.063:.073)
  const mid=leg?(narrow?.063:.069):(narrow?.047:.054)
  const bottom=leg?(narrow?.052:.059):(narrow?.039:.045)
  const compression=smooth(theta/1.5)
  const detail=w.height>450
  const tip=add(end,mul(b,leg?(boots?-.088:narrow?-.054:-.015):-.026))
  const radius=Math.min(.045,mid*.85)
  const upperLength=len(sub(root,bend)),lowerLength=len(sub(tip,bend))
  const raised=torso&&!leg?smooth((dot(a,torso.y)+1)/.91):0
  // At the crook, the cloth needs at least r*tan(theta/2) of room
  // along BOTH bones. Move neighbouring rows with the fillet, fading
  // the displacement to zero at the root and cuff so rows cannot cross.
  const outside=radius*(1-.76*compression)
  const room=Math.min(half*mid*1.16,.86*Math.min(upperLength,lowerLength)-outside)
  const rings:{center:V;direction:V;r:number;slide:V;fold:number;ridge:number}[]=[]
  function ring(center:V,angle:number,r:number,fold=0,slide:V=O,ridge=0){
    const direction=add(mul(inside,cos(angle)),mul(a,-sin(angle)))
    rings.push({center,direction,r,slide,fold,ridge})
  }
  for(let i=0;i<=5;i++){
    const phi=.028+i*(Math.PI/2-.028)/5
    const cap=leg?1:.905
    ring(add(root,mul(a,-top*cos(phi)*cap)),0,top*sin(phi))
  }
  function upper(t:number,r:number,fold=0,ridge=0){
    ring(mix(root,bend,t),0,r,fold,mul(a,-t*upperLength/(upperLength-radius)),ridge)
  }
  if(leg)upper(.13,top)
  upper(.24,top*.991,.009)
  if(leg){
    upper(.33,top*.968,.018)
    upper(.43,top*.935,.014)
  }
  upper(.54,top*.64+mid*.36,leg?.016:.025)
  const crease=leg?.034:.049
  const tension=.55+.82*compression
  upper(.68,top*.32+mid*.68,.021)
  upper(.748,mid*1.107,.028,crease*tension)
  upper(.792,mid*1.046,.021,-crease*tension*.9)
  upper(.824,mid*1.077,.036,crease*tension)
  // Fillet the elbow or knee in its natural bend plane.
  const n=w.height<=320?4:7
  for(let i=0;i<=n;i++){
    const t=i/n,phi=theta*t
    const bevel=half<.0001?mul(a,2*t-1):
      add(mul(inside,(1-cos(phi))/half),mul(a,sin(phi)/half-1))
    const fold=cos(4*Math.PI*t)*tension*crease
    ring(add(bend,mul(bevel,radius)),phi,mid*(1.064-.063*t),.043*sin(t*Math.PI),bevel,fold)
  }
  for(const [t,scale,wrinkle] of [[.226,1.05,.022],[.27,1.013,.028],[.32,1.04,.015],
    [.48,leg?1.045:1.018,.017],[.69,.995,.012],[.77,1.028,.025],[.803,.993,.024],[.85,1.041,.009],
    [.884,1.023,.014],[.9,1.001,.005],[.971,1,0],[1,.99,0],[1,.18,0]]){
    ring(mix(bend,tip,t),theta,scale*(mid+(bottom-mid)*smooth(t)),wrinkle,mul(b,(1-t)*lowerLength/(lowerLength-radius)))
  }
  const count=rings.length-1
  const nx=w.height<=320?10:detail?22:16
  function vertex(u:number,i:number):V{
    const {center,direction,r,slide,fold,ridge}=rings[i]
    const x=sin(u*tau+grain),z=-cos(u*tau+grain)
    const weave=fold*sin(3*u*tau+.81*i+side*.61)
    // Bias the fold toward the crook of the elbow and preserve the outside
    // contour. Slant a wrinkle across the arm instead of making hoop seams.
    const pressure=(.62+.38*x*compression)*(.58+.42*sin(u*tau*2+side*i*.3))
    const rr=r*(1+weave+ridge*pressure)
    const along=outside-radius+Math.max(x,0)*room
    const p:V=[
      center[0]+(direction[0]*x+axis[0]*z)*rr+along*slide[0],
      center[1]+(direction[1]*x+axis[1]*z)*rr+along*slide[1],
      center[2]+(direction[2]*x+axis[2]*z)*rr+along*slide[2],
    ]
    if(leg)return tuck(p,leg,narrow)
    if(torso&&i<7){
      // The top of the sleeve follows the shoulder line. Lifting the
      // arm pulls the cloth under the armpit into a shallow gusset.
      const d=sub(p,root),height=dot(d,torso.y)
      const inset=smooth((.055-side*dot(d,torso.x))/.101)
      const crest=smooth((height+.012)/.065)
      const under=raised*smooth(-height/.065)
      const weight=1-smooth((i-4)/3)
      const rise=.006*inset+.009*crest*(inset-1.43)-.033*under
      const draw=side*(.014*inset+.010*inset*crest+.011*under)
      return add(p,add(mul(torso.y,rise*weight),mul(torso.x,-draw*weight)))
    }
    return p
  }
  w.skin(surface(nx,count,true,vertex),origin,dye,leg?'trousers':'sleeve')
  const cuff=at({p:tip,x:cross(axis,b),y:b,z:mul(axis,-1)},O,grain)
  const dark=shade(dye,.635)
  const hem=leg?bottom*1.004:bottom*1.013
  w.cyl(cuff,[0,-.002,0],hem,.003,dark)
  if(torso&&detail){
    // Turn the seam to the outside of the sleeve. Keep its angular
    // coordinate attached to the cloth even as the forearm twists.
    const angle=(side<0?Math.PI:0)+side*.27
    const u=angle/tau
    const from=leg?10:5
    const span=count-from-1
    w.skin(surface(1,span,false,(q,j)=>{
      const p=vertex(u+(q-.5)*.006,from+j)
      return add(p,mul(norm(sub(p,rings[from+j].center)),.00145))
    }),origin,shade(dye,leg?.74:.78))
  }
  if(!leg){
    w.cyl(cuff,[0,.007,0],bottom*.898,.027,0xe3d4bb,.13)
    w.cyl(cuff,[0,.018,0],bottom*.905,.002,0xb89978,.13)
    const angle=torso?(side<0?Math.PI:0)+side*.72:1.25
    const trim=at(cuff,O,angle)
    if(narrow){
      w.skin(fitted('cinch'+narrow,[[-.058,hem*.993,hem*.993],[-.057,hem*1.067,hem*1.067],
        [-.028,hem*1.045,hem*1.045],[-.027,hem*.991,hem*.991]]),cuff,shade(dye,1.12),'wool')
      w.disc(trim,[0,-.041,hem*1.083],.006,.004,0x191c18,.2)
    }else{
      w.skin(fitted('turnup',[
        [-.043,hem*.94,hem*.94],[-.042,hem*1.08,hem*1.08],
        [-.009,hem*1.022,hem*1.022],[-.005,hem*.955,hem*.955]
      ]),cuff,shade(dye,.92),'wool')
      for(let i=0;i<2;i++)w.disc(trim,[0,-.011-i*.017,hem*1.012],.0057,.003,0x171a14,.21)
    }
  }
}

// The hand uses the palm as its local coordinate frame. Finger and thumb
// geometry are animated directly, so a pose remains valid from the back.
const knuckles=[
  // lateral centre, length, radius, MCP height, angle when open
  [-.029,.078,.0106,.086,-.20],[-.009,.084,.0105,.090,-.046],
  [ .011,.079,.0098,.086,.122],[ .029,.063,.0089,.077,.34]
]
const fingerProfile=[
  [0,.88],[.09,1],[.29,.95],[.37,.99],[.43,.98],[.50,.89],
  [.607,.866],[.685,.875],[.776,.805],[.889,.763],[.95,.68],[.988,.401],[1,.055]
]
export function hand(w:World,palm:Frame,fore:V,side:number,skin:number,narrow:boolean,pointing=0,curl=.22,spread=.1,prop?:'notebook'){
  // Palm +Y follows the fingers. The wrist comes out of the sleeve at
  // the same angle as the forearm, even while the palm rotates.
  const d:V=[dot(fore,palm.x),dot(fore,palm.y),dot(fore,palm.z)]
  const size=handScale(narrow),holding=prop==='notebook'
  const f={...palm,x:mul(palm.x,size),y:mul(palm.y,size),z:mul(palm.z,size)}
  const wrist:Section[]=[[-.045,.022,.016],[-.028,.029,.023],[-.004,.028,.021],[.012,.032,.021],
    [.027,.037,.02],[.044,.041,.019],[.063,.043,.016],[.082,.041,.013],[.089,.037,.01],[.093,.033,.004]]
  const turn=.45*pointing+.71*curl
  const palmAt=(u:number,i:number):V=>{
    const [y,x,z]=wrist[i],loc=mix(mul(d,y),[0,y,0],smooth((y+.04)/.068))
    const a=tau*u,q=sin(a),edge=q*side,bend=smooth((y-.01)/.08)
    const cup=Math.max(0,cos(a))*sin(a*2)**2
    // On the open supporting hand the four knuckle ridges recede into
    // the wrist. Keep the opposing palm surface flat against the pad.
    const ridge=holding&&cos(a)<0?.0038*sin(2*Math.PI*q)**2*
      smooth((y-.009)/.06)*(1-smooth((y-.074)/.02))*cos(a):0
    const depth=ridge+loc[2]+z*cos(a)+cup*.0025+(.003+.006*turn)*bend*q*q
    return [loc[0]+x*q,loc[1]-bend*.014*Math.max(edge,0)**2,
      holding&&y>=.044?Math.min(depth,notebook.back):depth]
  }
  w.skin(surface(w.height>450?(holding?42:22):14,wrist.length-1,true,palmAt),f,skin,'skin')
  function nail(center:V,length:number,width:number,tilt:number,splay:number){
    // Follow the terminal phalanx rather than the forearm.
    w.ball(at(f,center,0,tilt,-splay),O,[width,length,.0028],shade(skin,1.135),.22)
  }
  for(let i=0;i<knuckles.length;i++){
    const [x,h,r,start,fan]=knuckles[i]
    const grip=curl*(1-pointing)*(i===0?.75:.96+.095*i)+(i?pointing:0)
    const spreadAngle=holding?.23*fan*side:(.028+.972*spread)*fan*side*(1-Math.min(1,grip))
    // The little finger closes first. Bend limits belong to each joint
    // rather than distributing the same rotation along a rubber tube.
    const angle=(t:number)=>{
      const base=(.038+.028*i)*(1-pointing)
      const root=1.22*grip+.09*grip**2+base
      return root+grip*(1.62*smooth((t-.328)/.154)+.901*smooth((t-.62)/.138))
    }
    let y=start-.006,z=.002+(.003+.006*turn)*(x/.042)**2,dx=x*side
    const baseZ=z
    const path=fingerProfile.map(([t,scale],j)=>{
      let tilt=angle(t)
      if(j){
        const prev=fingerProfile[j-1][0],a=angle((prev+t)/2)
        const length=h*(t-prev)
        if(holding){
          // Solve the distal pad against the cover while retaining the
          // length of each phalanx and the rounded end of the finger.
          const target=notebook.back-r*Math.max(.76,scale)
          tilt=Math.asin((baseZ+(target-baseZ)*smooth(t/.68)-z)/length)
        }
        const pitch=holding?tilt:a
        y+=length*cos(pitch)*cos(spreadAngle)
        dx+=length*cos(pitch)*sin(spreadAngle)
        z+=length*sin(pitch)
      }
      return {y,z,dx,tilt,radius:r*scale}
    })
    w.skin(surface(w.height>480?10:7,path.length-1,true,(u,j)=>{
      const {y,z,dx,tilt,radius}=path[j],depth=radius*cos(u*tau)
      const lateral=radius*sin(u*tau)
      return [dx+lateral*cos(spreadAngle),y-depth*sin(tilt)-lateral*sin(spreadAngle),z+depth*cos(tilt)]
    }),f,skin,'skin')
    if(w.height>480){
      const tip=path[9],offset=tip.radius*.935
      nail([tip.dx,tip.y+offset*sin(tip.tilt),tip.z-offset*cos(tip.tilt)],h*.151,r*1.17,tip.tilt,spreadAngle)
    }
  }
  // Saddle joint moves the thumb away from the palm when presenting,
  // then across the knuckles when pointing. A wide base forms the web.
  const flex=smooth(turn)
  const thumb:Section[]=holding?notebookThumb:[
    [.003,.009,.009,.002,.017],[.02,.017,.015,.006,.022],
    [.035,.019,.018,.01,.029],[.046,.016,.016,.015,.034],
    [.055,.013,.013,.019,.038],[.068,.0126,.013,.024,.042],
    [.077,.012,.011,.027,.045],[.087,.011,.01,.031,.045],
    [.096,.009,.009,.032,.044],[.102,.006,.006,.033,.043],[.104,.001,.001,.034,.043]
  ]
  const pad=thumb.map(([y,rx,rz,z=0,x=0])=>{
    if(holding)return {y,x:-side*x,z,rx,rz}
    const q=smooth((y-.027)/.075)
    return {y:y-q*(.019*spread+.004*flex),x:-side*(x+q*(.034*spread-.025*flex)),z:z+.027*q*flex,rx,rz}
  })
  w.skin(surface(12,pad.length-1,true,(u,i)=>{
    const {x,y,z,rx,rz}=pad[i]
    return [x+rx*sin(tau*u),y,z+rz*cos(tau*u)]
  }),f,skin,'skin')
  if(w.height>480){
    const tip=pad[7]
    if(holding)nail([tip.x+.004,tip.y+.003,tip.z+.0095],.016,.012,0,.81)
    else w.ball(at(f,[tip.x-side*.008,tip.y,tip.z-.003],side*1.13,0,side*(spread*.59-flex*.4)),
      O,[.013,.016,.003],shade(skin,1.135),.22)
  }
  if(holding)drawNotebook(w,f)
}

export function shoes(w:World,shoe:Frame,knee:V,side:number,skin:number,narrow:boolean,boots:boolean){
  const trainer=!narrow&&!boots
  const leather=boots?0x583426:trainer?0xf5ebd9:0x312624
  const sole=trainer?0xc5bba7:0x171516
  const welt=trainer?0xfdf4df:boots?0x8f6044:0x48372b
  const f=narrow?{...shoe,x:mul(shoe.x,.95),z:mul(shoe.z,shoeDepth(narrow))}:shoe
  // The shin and shoe can point in different directions during heel lift.
  // Carry the ankle inside the trouser leg, not vertically through its side.
  const up=norm(sub(knee,shoe.p))
  const lateral=norm(cross(up,shoe.z))
  const ankle:Frame={p:shoe.p,x:lateral,y:up,z:cross(lateral,up)}
  w.skin(fitted('ankle',[
    [-.025,.027,.031],[-.005,.036,.04],[.037,.032,.034],[.085,.035,.039]
  ],16),ankle,narrow?skin:0x322e2a,narrow?'skin':'knit')
  const heel=trainer?-.052:-.061
  // A shoe last with a narrow heel and broader toe box.
  function last(name:string,profile:Section[]){
    return pattern('last'+name+(trainer?1:0),()=>surface(24,profile.length-1,true,(u,row)=>{
      const [y,width,depth,offset=0]=profile[row],a=u*tau
      return [width*sin(a)*(1+.17*cos(a)),y,offset+depth*cos(a)]
    }))
  }
  w.skin(last('sole',[[-contact.height,.002,.002,contact.centre],[-contact.height,.054,contact.radius,contact.centre],[-.079,.059,.131,.062],
    [heel,.059,.131,.062],[heel,.01,.03,.062]]),f,sole)
  w.skin(last('welt',[[heel-.013,.058,.131,.062],[heel-.01,.061,.134,.062],
    [heel,.06,.131,.062],[heel+.002,.056,.126,.062]]),f,welt)
  w.skin(last('shoe',[[heel,.057,.13,.062],[heel+.011,.058,.129,.062],
    [-.029,.056,.119,.055],[-.017,.052,.08,.024],[.005,.046,.055,.001],
    [.011,.041,.046,-.002],[.011,.02,.026,0]]),f,leather,'leather')
  if(boots){
    w.skin(fitted('boot',[[-.02,.043,.052],[.005,.045,.054],[.022,.05,.055],[.096,.062,.064],[.11,.066,.069],[.112,.048,.056]]),ankle,leather,'leather')
    w.cyl(ankle,[0,.106,0],.069,.008,welt)
  }
  if(trainer||boots){
    const lace=trainer?0xfdf4e6:0x32251c
    for(let i=0;i<5;i++){
      const y=-.022+i*.0069,z=.118-.014*i,width=.029-.001*i
      // Raised laces, crossed over the instep with a short tongue.
      for(const direction of [-1,1]){
        const a:V=[direction*width,y,z],b:V=[0,y+.006+.002*direction,z-.002]
        w.rod(f,a,b,.0028,lace,.12)
        if(w.height>450)w.joint(f,a,.0037,shade(sole,.86))
      }
    }
    w.rod(f,[side*.057,-.037,.061],[side*.041,-.007,.01],.0022,welt)
    w.rod(f,[side*.056,-.036,.05],[side*.04,-.008,-.003],.002,shade(sole,.89))
    w.skin(last('quarter',[[-.035,.049,.057,-.011],[-.011,.048,.056,-.011],
      [.006,.047,.052,-.012],[.010,.045,.047,-.011]]),f,shade(leather,.935),'leather')
  }else{
    const strap=at(f,[0,-.014,.085],0,.35)
    w.box(strap,O,[.088,.011,.034],welt,true)
    w.box(strap,[0,.005,0],[.053,.004,.009],0x241d19,true)
    w.rod(strap,[-.025,.008,0],[.025,.008,0],.0025,0xb69964,.23)
  }
}
