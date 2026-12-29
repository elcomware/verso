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
  const body={
    pen:gradient(34,'#102138','#3a6284','#163654','#0f2036','#070f1c'),
    stylus:gradient(34,'#20262d','#555f6a','#343e49','#171e24','#0c0e11'),
    chalk:gradient(34,'#b2b2aa','#faf9ef','#f4f1e9','#dddbd0','#aca99f'),
  }[tool]

  // Retain the cutout at the far end and the shadow between fingers.
  c.globalCompositeOperation='source-atop'
  const barrel=new Path2D('M66 -30 L102 -30 Q107 -24 178 -33 L442 -39 H520 V33 L241 35 C163 -30 154 -24 134 -23 Q96 -17 104 31 H66 Z')
  c.save()
  c.clip(barrel)
  c.fillStyle=body
  c.fillRect(88,-42,440,84)
  if(tool==='pen'){
    c.fillStyle=steel
    c.fillRect(435,-42,15,84)
    paint('M448 -15 H348 Q333 -10 346 -5 H448 Z','#09192b80')
    paint('M448 -18 H348 Q333 -13 346 -9 H448 Z',steel)
  }else if(tool==='stylus'){
    // Graphite tablet pen with a raised side switch and a recessed seam.
    c.fillStyle='#10151c'
    c.fillRect(445,-42,4,84)
    paint('M265 -19 H336 A8 8 0 0 1 336 -3 H265 A8 8 0 0 1 265 -19','#10161d')
    paint('M265 -18 H336 A6 6 0 0 1 336 -6 H265 A6 6 0 0 1 265 -18',gradient(18,'#969fa6','#495159','#202831'))
  }else{
    // Paper band on a stick of chalk. Leave both ends exposed.
    c.fillStyle=gradient(34,'#b5681e','#ffd576','#f2aa3b','#c27c25','#a45115')
    c.fillRect(203,-40,212,80)
    c.fillStyle='#5a321ca8'
    for(const x of [212,394,402])c.fillRect(x,-40,3,80)
  }
  c.restore()

  // Replace the projecting felt tip, keeping every tool pinned at (0,0).
  c.clearRect(-4,-36,98,72)
  c.globalCompositeOperation='source-over'
  if(tool==='pen'){
    paint('M0 0 Q0 -4 18 -5 L18 5 Q0 4 0 0','#122333')
    paint('M11 -4 L71 -23 V23 L11 4 Z',gradient(20,'#465763','#e5ebed','#7c8d9a','#273542','#c2c9cc'))
    paint('M59 -21 L66 -23 V23 L59 21 Z',body)
    paint('M66 -22 L95 -29 V30 L66 22 Q61 0 66 -22',body)
    paint('M70 -23 L76 -25 Q71 0 76 25 L70 23 Q65 0 70 -23',steel)
  }else if(tool==='stylus'){
    paint('M0 0 Q0 -4 7 -4 L27 -6 V6 L7 4 Q0 4 0 0','#12161a')
    paint('M18 -6 L95 -29 V30 L18 6 Q15 0 18 -6',body)
    paint('M78 -24 L81 -25 Q77 0 81 25 L78 24 Q74 0 78 -24','#0d1319')
  }else{
    // A worn, bevelled face reaches the same origin as the fine nib.
    paint('M0 0 L3 -13 L10 -19 L24 -25 L31 -24 L34 -27 L95 -29 V30 L19 27 L12 22 L6 21 Z',body)
    paint('M0 0 L3 -13 L10 -19 L24 -25 Q13 1 19 27 L12 22 L6 21 Z','#b5afa67a')
  }

  // Let the thumb shadow cross the join between the shaft and its tip.
  c.globalCompositeOperation='source-atop'
  const shade=c.createRadialGradient(144,27,44,144,27,72)
  shade.addColorStop(0,'#23130961')
  shade.addColorStop(1,'#23130900')
  c.fillStyle=shade
  c.fill(barrel)
  c.restore()
}
