import type { ElementAsset, ElementPath } from './elements.ts'

// Families of curves keep their spacing at export resolution without raster assets.
type Point = [number, number]
const round = (v: number) => Math.round(10 * v) / 10
const pt = (x: number, y: number) => round(x) + ' ' + round(y)
const series = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('')
const circle = (x: number, y: number, r: number) =>
  `M${pt(x-r, y)}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`

const paths = (id: number, en: string, fr: string, width: number, height: number,
  strokes: ElementPath[]): ElementAsset => ({ id, category:'Illustrations', en, fr, width, height, paths:strokes })

export const illustrations: ElementAsset[] = [
  paths(191, 'Engraved leaf', 'Feuille gravée', 260, 320, engravedLeaf()),
  paths(192, 'Botanical sprig', 'Rameau botanique', 270, 320, sprig()),
  paths(193, 'Arched gateway', 'Porte en arc', 260, 320, archway()),
  paths(194, 'Colonnade', 'Colonnade', 455, 280, colonnade()),
  paths(195, 'Halftone spike', 'Pic en demi-teinte', 500, 250, halftone()),
  paths(196, 'Tidal contours', 'Courbes de marée', 500, 240, [
    { d:series(36, i => `M0 ${49+4*i}C110 ${48+5*i} 76 ${235-i} 225 ${135+2*i}S365 ${-70+7*i} 500 ${87+4*i}`),
      stroke:1.75, gradient:[18,60,488,205,.38,-.28] },
  ]),
  paths(197, 'Silk ribbon', 'Ruban de soie', 500, 240, [
    { d:series(48, i => `M0 ${52+3*i}C174 ${366-8*i} 311 ${-142+8*i} 500 ${157-i}`),
      stroke:1.36, gradient:[0,198,477,49,-.24,.37] },
  ]),
  paths(198, 'Folded planes', 'Plans pliés', 370, 320, [
    { d:'M4 200L236 4L147 182Z', gradient:[68,162,231,27,.08,.76] },
    { d:'M4 200L147 182L94 256Z', gradient:[13,197,123,208,-.25,-.67] },
    { d:'M94 256L236 4L297 74Z', gradient:[108,237,271,37,-.33,.39] },
    { d:'M94 256L297 74L183 316Z', gradient:[159,183,258,241,-.56,.26] },
    { d:'M183 316L297 74L367 126Z', gradient:[239,172,305,245,.63,-.23] },
    { d:'M94 256L297 74L183 316M4 200L147 182', stroke:1.3, tone:.82, opacity:.74 },
  ]),
  paths(199, 'Solar engraving', 'Gravure solaire', 320, 320, [
    { d:series(96, i => {
      const angle = Math.PI*i/48
      const ray = (r:number, offset=0) => pt(160+r*Math.sin(angle+offset),160-r*Math.cos(angle+offset))
      return `M${ray(57,-.023)}L${ray(i%3===0 ? 159 : 131)}L${ray(57,.023)}Z`
    }), gradient:[54,0,296,290,.34,-.35] },
    { d:circle(160,160,51), stroke:2 },
    { d:circle(160,160,43), gradient:[142,116,172,207,.71,-.44] },
  ]),
  paths(200, 'Terraced hills', 'Collines en terrasses', 500, 260, [
    { d:circle(338,63,60), gradient:[338,5,338,123,.67,.17] },
    { d:'M0 149C84 140 175 20 241 51S364 142 500 81V260H0Z', gradient:[80,81,430,202,.68,.24] },
    { d:'M0 114C181 38 248 238 500 122V260H0Z', gradient:[344,113,83,213,.33,-.22] },
    { d:'M0 200C196 242 300 66 500 103V260H0Z', gradient:[256,136,293,265,.15,-.45] },
    { d:series(10,i => `M0 ${207+4*i}C196 ${249+2*i} 300 ${73+13*i} 500 ${110+10*i}`),
      stroke:1.2, opacity:.57, tone:.74 },
    { d:'M0 229C157 180 308 259 500 171V260H0Z', gradient:[111,211,447,238,-.64,-.1] },
  ]),
  paths(201, 'Orbital paths', 'Trajectoires orbitales', 340, 340, [
    { d:series(9,i => {
      const x = 161*Math.cos(i*Math.PI/9), y = 161*Math.sin(i*Math.PI/9)
      const start = pt(170+x,170+y), end = pt(170-x,170-y)
      const arc = `A161 71 ${20*i} 0 1 `
      return `M${start}${arc}${end}${arc}${start}Z`
    }), stroke:1.7, gradient:[71,29,232,311,.37,-.44] },
    { d:circle(170,170,55), gradient:[146,115,192,229,.61,-.35] },
    { d:circle(331,170,8)+circle(47,67,9)+circle(90,309,8), tone:-.37 },
  ]),
  paths(202, 'Gradient ground', 'Fond en dégradé', 320, 320, [
    { d:'M0 0H320V320H0Z', gradient:[0,0,320,320,.36,-.46] },
  ]),
]

function engravedLeaf(): ElementPath[] {
  // Each vein starts on the midrib just below its endpoint on the margin.
  const root: Point = [49, 273], tip: Point = [232, 6]
  const left: Point[] = [root, [-14, 96], [122, 75], tip]
  const right: Point[] = [root, [270, 268], [221, 147], tip]
  const centre: Point[] = [root, [116, 187], [138, 127], tip]
  function sample(curve: Point[], t: number): Point {
    const u = 1-t
    const v = (axis: 0 | 1) => u**3 * curve[0][axis] + 3*u*u*t * curve[1][axis]
      + 3*u*t*t * curve[2][axis] + t**3 * curve[3][axis]
    return [v(0), v(1)]
  }
  function veins(edge: Point[], side: number) {
    return series(38, i => {
      const t = (i+1)/40
      const [x, y] = sample(centre, t)
      const [a, b] = sample(edge, t + .36*t*(1-t))
      const bow = 26*t*(1-t)
      return `M${pt(x,y)}Q${pt(.48*x+.52*a+side*bow, .48*y+.52*b-bow)} ${pt(a,b)}`
    })
  }
  const branch = ([, p, q, end]: Point[]) => `C${p} ${q} ${end}`
  const spine = `M${root}${branch(centre)}`
  const returnPath = `C${centre[2]} ${centre[1]} ${root}Z`
  return [
    { d: `M${root}${branch(left)}${returnPath}`, gradient: [45, 92, 169, 218, .52, -.08] },
    { d: `M${root}${branch(right)}${returnPath}`, gradient: [170, 36, 118, 260, -.46, .15] },
    { d: veins(left, -1), stroke: 1.1, tone: -.45, opacity: .62 },
    { d: veins(right, 1), stroke: 1.2, tone: .72, opacity: .83 },
    { d: 'M23 312Q40 269 66 251L29 316Z', tone: -.28 },
    { d: spine, stroke: 3.2, gradient: [51, 269, 229, 9, .8, .12] },
  ]
}

function halftone(): ElementPath[] {
  // Smooth print envelope and dots share the same peak at (300,12).
  const y = (x:number) => {
    const bump = (u:number,s:number) => Math.exp(-(((x-u)/s)**2))
    return 207-50*bump(36,37)-62*bump(130,34)-49*bump(245,41)-187*bump(300,20)-50*bump(480,38)
  }
  const line = series(251, i => (i ? 'L' : 'M') + pt(2*i,y(2*i)))
  // Each row is a sequence of runs of equal-sized dots. Narrower strokes
  // at the foot of the graph fade to the background, including dark paper.
  const dots: ElementPath[] = [{ d:line, stroke:1.9 }]
  for (let row=0; row<30; row++) {
    const height=244-row*8
    let d='', inside=false
    for (let x=4; x<=508; x+=8) {
      const visible = x<500 && height>=y(x)+6
      if (visible && !inside) d+='M'+pt(x,height)
      if (!visible && inside) d+='H'+(x-7)
      inside=visible
    }
    if (d) dots.push({ d, stroke:round(Math.min(4.5,.8+row*.21)), dash:[.01,7.99], opacity:Math.min(1,.25+row*.048) })
  }
  return dots
}

function sprig(): ElementPath[] {
  const leaves = [
    [134, 262, 12, 184], [153, 199, 258, 134], [165, 147, 66, 45],
    [175, 94, 199, 6], [144, 233, 220, 239], [171, 118, 243, 53],
    [155, 191, 16, 118],
  ]
  const paths: ElementPath[] = [{ d: 'M106 316Q140 267 175 94Q151 256 112 317Z', tone: -.36 }]
  for (const [x,y,u,v] of leaves) {
    const a = u-x, b = v-y
    const p = (t: number, w: number) => pt(x+t*a-w*b, y+t*b+w*a)
    paths.push(
      { d: `M${x} ${y}C${p(.32,-.23)} ${p(.57,-.12)} ${u} ${v}C${p(.68,.12)} ${p(.39,.31)} ${x} ${y}Z`,
        gradient: [x, y, u, v, -.43, x>u ? .53 : .28] },
      { d: `M${x} ${y}Q${p(.42,.02)} ${p(.93,0)}` + series(9, i => {
        const t = .12+i*.066
        return `M${p(t,.01)}Q${p(t+.07,.09)} ${p(t+.16,.12*Math.sin(t*3+.6))}`
      }), stroke: 1, tone: .83, opacity: .74 },
    )
  }
  return paths
}

function archway(): ElementPath[] {
  const arch = (inset: number) => {
    const r = 130-inset
    return `M${inset} 320V130A${r} ${r} 0 0 1 ${260-inset} 130V320`
  }
  return [
    { d: arch(1)+'Z', gradient:[0,0,260,320,.62,-.35] },
    { d: series(11, i => arch(6+i*4)), stroke: 1.45, gradient:[0,0,230,275,.93,.27] },
    { d: arch(52)+'Z', gradient: [96,68,185,268,-.53,.19] },
    { d: circle(130,141,39), gradient:[130,101,130,180,.96,.57] },
    { d: 'M52 198L208 265V320H52Z', gradient:[52,198,208,303,.3,-.27] },
    { d: 'M208 192L52 265V320H208Z', gradient:[126,232,157,316,.57,.09] },
    { d: 'M52 273H208M52 292H208M130 266L86 320M130 266L174 320M130 266V320',
      stroke: 1.25, tone: .87, opacity: .73 },
  ]
}

function colonnade(): ElementPath[] {
  const paths: ElementPath[] = []
  for (let i=0; i<4; i++) {
    const x = 109*i
    paths.push(
      { d:`M${x} 280V66A64 64 0 0 1 ${x+128} 66V280H${x+99}V72A35 35 0 0 0 ${x+29} 72V280Z`,
        gradient: [x,280,x+81,15,-.49,.45] },
      { d:`M${x+29} 280V72A35 35 0 0 1 ${x+90} 49Q${x+49} 39 ${x+49} 90V255Z`,
        gradient: [x,48,x+55,240,-.61,-.06] },
      { d:`M${x} 280L${x+29} 280L${x+83} 212V202Z`, gradient:[x+13,280,x+87,198,-.2,.81] },
      { d:series(5, j => `M${x+3+j*5} 273V76`), stroke:1.1, tone:.72, opacity:.66 },
    )
  }
  return paths
}
