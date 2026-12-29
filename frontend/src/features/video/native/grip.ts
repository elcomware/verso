import {at,cos,mul,sin,tau,type Frame,type V,type World} from '../stage3d/geometry.ts'
import {pattern,surface,type Section} from './pattern.ts'

// Contact planes in palm space, metres. The cover rests on the finger
// pads and the opposing thumb reaches around the outer edge to the page.
export const notebook={left:-.041,right:.125,bottom:.046,top:.264,back:.020,page:.034}
const {left,right,bottom,top,back,page}=notebook
const centre:V=[(left+right)/2,(bottom+top)/2,(back+page)/2]
export const handScale=(narrow:boolean)=>narrow?.925:1
export const notebookCentre=(narrow:boolean)=>mul(centre,handScale(narrow))

// The thumb leaves the palm below the book, clears its left edge, then
// lies flat against the paper. Sections are y, radii, depth, lateral reach.
export const notebookThumb:Section[]=[
  [.004,.009,.009,.002,.017],[.020,.017,.015,.009,.030],
  [.033,.015,.014,.017,.044],[.043,.013,.013,.025,.056],
  [.056,.013,.012,.037,.058],[.066,.012,.011,page+.012,.053],
  [.075,.013,.011,page+.011,.041],[.084,.013,.010,page+.010,.030],
  [.091,.011,.009,page+.009,.021],[.098,.007,.006,page+.009,.015],
  [.101,.001,.001,page+.009,.013]
]

export function drawNotebook(w:World,palm:Frame){
  const frame=at(palm,centre)
  const width=right-left,height=top-bottom,depth=page-back
  const navy=0x243953,brass=0xd19d57
  // A bound pad with its cover folded back. Both skins are cached in
  // object space. Only the hand transform changes from frame to frame.
  function sheet(name:string,inset:number,z0:number,z1:number,colour:number){
    const r=.005
    const mesh=pattern(name,()=>{
      const sheet=surface(20,5,true,(u,j)=>{
        const i=Math.round(u*20)%20,sector=Math.floor(i/5)
        const angle=(sector+(i%5)/4)*Math.PI/2
        const x=(sector<2?1:-1)*(width/2-r-inset)+r*sin(angle)
        const y=(sector===1||sector===2?1:-1)*(height/2-r-inset)-r*cos(angle)
        const scale=j===0||j===5?0:j===1||j===4?.994:1
        return [x*scale,y*scale,j<2?z0:j===2?z0+.0004:j===3?z1-.0004:z1]
      })
      // The fan centres share one planar normal, including at the seam.
      for(const row of [0,1,4,5])for(let i=0;i<=20;i++){
        sheet.vertices.set([0,0,row<2?-1:1],(row*21+i)*6+3)
      }
      return sheet
    })
    w.skin(mesh,frame,colour)
  }
  sheet('notebook-cover',0,-depth/2,-depth/2+.003,navy)
  sheet('notebook-pages',.002,-depth/2+.003,depth/2,0xf8edd4)
  // Cloth spine, inset gold foil and ruled writing surface.
  w.box(frame,[0,.094,-.00745],[.165,.020,.0012],0x395271)
  w.box(frame,[0,.083,-.0074],[.163,.0014,.001],brass)
  w.box(frame,[.063,-.006,-.00755],[.008,.206,.0016],0xc58134)
  w.box(frame,[.063,-.110,.002],[.008,.006,.009],0xc58134)
  for(let i=0;i<14;i++)w.box(frame,[0,.077-i*.0125,.0072],[.136,.0007,.0005],0xb7b5a8)
  const ring=pattern('notebook-wire',()=>surface(7,16,true,(u,j)=>{
    const r=.012+.00165*cos(tau*u)
    return [.00165*sin(tau*u),r*sin(j*tau/16),r*cos(j*tau/16)]
  }))
  for(let i=-6;i<=6;i++)w.skin(ring,at(frame,[i*.012,.103,0]),brass)
}
