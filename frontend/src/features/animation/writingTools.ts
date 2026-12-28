import type { ObjectMotion } from './objectMotion'

export type WritingTool = Exclude<NonNullable<ObjectMotion['handAssetId']>,'hand'>

// Local coordinates in marker.webp, with the horizontal axis running from
// the writing point to the cap. Only the exposed instrument changes. The
// index finger, thumb, grip, wrist and sleeve always come from the photo.
export function fitTool(c:CanvasRenderingContext2D,tool:Exclude<WritingTool,'marker'>) {
  c.save()
  c.rotate(-.527)
  const gradient=(r:number,...colors:string[])=>{
    const g=c.createLinearGradient(0,-r,0,r)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function paint(d:string,fill:string|CanvasGradient) {
    c.fillStyle=fill
    c.fill(new Path2D(d))
  }
  const steel=gradient(32,'#657781','#ecf6fc','#97a7b2','#435365','#bacad0')
  const body=tool==='pen'?gradient(34,'#102138','#3a6284','#163654','#0f2036','#070f1c'):
    tool==='stylus'?gradient(34,'#3a414c','#727e8a','#4a525c','#222b36','#171e25'):
    gradient(34,'#b86519','#ffdc79','#ffb236','#d47b22','#a45115')

  // Retain the cutout at the far end and the shadow between fingers.
  c.globalCompositeOperation='source-atop'
  const barrel=new Path2D('M88 -30 L102 -30 Q107 -24 178 -33 L442 -39 H520 V33 L241 35 C163 -30 154 -24 134 -23 Q96 -17 104 31 H88 Z')
  c.save()
  c.clip(barrel)
  c.fillStyle=body
  c.fillRect(88,-42,440,84)
  c.fillStyle=tool==='stylus'?'#151b22':steel
  c.fillRect(435,-42,tool==='pen'?15:6,84)
  if(tool==='pen'){
    paint('M448 -15 H348 Q333 -10 346 -5 H448 Z','#09192b80')
    paint('M448 -18 H348 Q333 -13 346 -9 H448 Z',steel)
  }
  if(tool==='chalk')c.fillRect(459,-41,68,82)
  // A little shade where the thumb wraps in front of the barrel.
  const shade=c.createRadialGradient(144,27,44,144,27,72)
  shade.addColorStop(0,'#23130961')
  shade.addColorStop(1,'#23130900')
  c.fillStyle=shade
  c.fillRect(93,-36,132,78)
  c.restore()

  // Replace the projecting felt tip, keeping every tool pinned at (0,0).
  c.clearRect(-4,-36,98,72)
  c.globalCompositeOperation='source-over'
  if(tool==='pen'){
    paint('M0 0 Q0 -4 18 -5 L18 5 Q0 4 0 0','#122333')
    paint('M11 -4 L71 -23 V23 L11 4 Z',gradient(20,'#465763','#e5ebed','#7c8d9a','#273542','#c2c9cc'))
    paint('M59 -21 L66 -23 V23 L59 21 Z',body)
  }else if(tool==='stylus'){
    paint('M0 0 Q0 -6 27 -10 L74 -25 V25 L27 10 Q0 6 0 0',gradient(22,'#93a6b4','#ffffff','#ccd2d3','#87969f'))
  }else{
    paint('M0 0 L3 -13 L13 -17 H72 V17 H11 L2 13 Z',gradient(17,'#a8baca','#fffefa','#dbe1dd','#9aabb3'))
    paint('M48 -21 H73 V21 H48 Q42 0 48 -21',steel)
  }
  paint('M66 -22 L95 -29 V30 L66 22 Q61 0 66 -22',body)
  if(tool!=='stylus')paint('M70 -23 L76 -25 Q71 0 76 25 L70 23 Q65 0 70 -23',steel)
  c.restore()
}
