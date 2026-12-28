import type { ObjectMotion } from './objectMotion'

type Paint = string | CanvasGradient
type Pose = 'write' | 'touch' | 'erase'

// Radians from the point of contact to the far end of each sleeve.
// This includes the bend at the wrist, which differs between the poses.
export const illustratedAngle = {write:.54,touch:.60,erase:.64}

// Each ramp runs from contact shadow to warm top light. Nail beds stay
// translucent and slightly pink even in the deepest skin tone.
const skin = {
  light:  ['#883d2c','#b7694c','#d98b68','#efa882','#f9c09e','#ffdfbb','#f4aa99','#ffe2cd'],
  medium: ['#612f25','#87432c','#af5b38','#cb7850','#df9669','#fac294','#e9a28a','#ffdaca'],
  dark:   ['#351b1c','#522822','#713625','#884931','#a65e40','#cd8960','#cb8371','#f2bb9e'],
}

const curves = new Map<string,Path2D>()
function curve(d:string) {
  let path=curves.get(d)
  if(!path)curves.set(d,path=new Path2D(d))
  return path
}

// The finite fabric is shared by all vector poses. Keep the soft end
// on a separate surface so the mask never touches the artwork below.
let fabric:HTMLCanvasElement|undefined
function sleeveFabric() {
  if(fabric)return fabric
  const image=document.createElement('canvas')
  image.width=278
  image.height=256
  const c=image.getContext('2d')!
  c.scale(2,2)
  c.translate(0,64)
  const cloth=c.createLinearGradient(0,-54,0,55)
  const colours=['#283849','#466277','#31465b','#1b2c40','#122033']
  colours.forEach((colour,i)=>cloth.addColorStop(i/4,colour))
  c.fillStyle=cloth
  c.fill(curve('M6 -47C50 -49 91 -59 129 -57L240 -61V62L119 59Q46 58 4 48Q15 2 6 -47Z'))
  const fade=c.createLinearGradient(72,0,138,0)
  fade.addColorStop(0,'#000')
  fade.addColorStop(1,'#0000')
  c.globalCompositeOperation='destination-in'
  c.fillStyle=fade
  c.fillRect(0,-64,139,128)
  fabric=image
  return image
}

// The pen point, index pad or centre of the eraser is always the local
// origin. The caller takes care of motion, orientation and canvas scaling.
export function drawIllustratedHand(c:CanvasRenderingContext2D,s:ObjectMotion,pose:Pose):void {
  const [deep,edge,shade,mid,skinLight,sun,rose,pearl] = skin[s.skinTone??'medium']
  const tool=s.handAssetId??'marker'
  const fill=(d:string,paint:Paint)=>{
    c.fillStyle=paint
    c.fill(curve(d))
  }
  const line=(d:string,paint:Paint,width=.75)=>{
    c.strokeStyle=paint
    c.lineWidth=width
    c.stroke(curve(d))
  }
  const gradient=(x:number,y:number,u:number,v:number,...colors:string[])=>{
    const g=c.createLinearGradient(x,y,u,v)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  const light=(x:number,y:number,rx:number,ry:number,color:string,angle=0)=>{
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(rx,ry)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,color)
    g.addColorStop(1,color.slice(0,7)+'00')
    c.fillStyle=g
    c.fillRect(-1,-1,2,2)
    c.restore()
  }
  const nail=(x:number,y:number,angle:number,length:number,height:number)=>{
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(length/16,height/12)
    const plate='M1 2Q3 0 10 0C18 0 18 10 13 11Q9 13 2 10Q-1 8 1 2Z'
    line(plate,edge+'99',1.45)
    fill(plate,gradient(8,0,8,11,pearl,rose,rose,shade))
    fill('M1 2Q2 1 4 1Q1 5 3 10L1.5 9Q0 6 1 2Z',pearl+'bf')
    fill('M4 2Q10 0.6 13 2Q10 2 4 3Z','#ffffff8c')
    line('M16 4Q18 9 13 11',sun+'ad',.7)
    c.restore()
  }
  const sleeve=(x:number,y:number,angle:number)=>{
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    if(!s.shortCuff)c.drawImage(sleeveFabric(),0,-64,139,128)
    fill('M-5 -49Q-2 -51 19 -49L25 51Q8 53 -7 50Q9 5 -5 -49Z',
      gradient(0,-46,0,47,'#bacad1','#f8faf9','#dde6e9','#adbfc9','#8196a5'))
    line('M-1 -42Q9 3 -3 43','#556e803f',1.35)
    fill('M13 -53Q40 -53 67 -52Q74 -18 66 55Q35 55 10 54Q24 9 13 -53Z',
      gradient(0,-51,0,52,'#1a3045','#435e74','#30465c','#1e3249','#142232'))
    line('M15 -46Q26 4 13 48','#8ba3ae70')
    line('M65 -49Q71 -20 64 52','#07142480',1.3)
    line('M63 -48Q69 -22 62 51','#ffffff24',1)
    if(!s.shortCuff)fill('M69 -32Q81 -25 99 -26Q87 -20 69 -21Z M67 39Q86 31 96 29Q87 30 67 28Z','#06182b50')
    c.restore()
  }

  c.save()
  c.lineJoin=c.lineCap='round'
  if(pose==='write'){
    // Palm and three bent fingers behind the barrel. The index comes
    // over the pen from above and the thumb meets it from below.
    const palm='M36 -14C45 -34 90 -57 118 -46C138 -41 148 -40 155 -24Q166 -21 171 -6C183 0 184 15 193 25Q200 35 256 72L197 142C169 107 145 87 124 77Q105 74 98 64Q80 64 73 47Q58 47 53 32Q42 28 37 11Q33 5 36 -14Z'
    fill(palm,gradient(159,-30,85,68,skinLight,mid,shade,edge,deep))
    c.shadowColor='transparent'
    c.save()
    c.clip(curve(palm))
    light(164,35,68,54,skinLight+'f0',.7)
    light(174,-2,67,18,sun+'60',1)
    light(116,46,67,36,deep+'bc',.65)
    light(85,-22,66,28,deep+'fb',-.35)
    fill('M91 29C94 54 105 73 119 71Q121 71 121 68Q107 62 107 46Z',gradient(105,45,112,69,edge,mid,edge))
    fill('M66 15Q72 60 94 62Q98 62 101 55Q94 51 94 29Z',gradient(89,22,79,58,edge,skinLight,shade,edge))
    fill('M47 -2Q49 43 71 45Q86 48 92 30L86 3Z',gradient(66,4,62,44,deep,mid,skinLight,shade,edge))
    fill('M33 -14C35 12 43 34 57 33Q73 31 70 10L65 -8Z',gradient(43,-11,60,33,deep,shade,skinLight,mid,edge))
    light(48,13,8,15,sun+'ba',-.5)
    light(69,36,14,8,sun+'65',.2)
    light(153,55,39,21,mid+'55',.64)
    line('M51 21Q56 23 65 17M69 38Q74 37 79 32M88 54Q94 53 96 49',edge+'88')
    c.restore()

    // A different barrel, tip and finish for each drawing instrument.
    c.save()
    c.rotate(-.53)
    const silver=gradient(0,-6,0,6,'#53616b','#faffff','#acbcc5','#344655','#738899')
    const black=gradient(0,-8,0,8,'#0d2030','#50677a','#203448','#08101b')
    if(tool==='chalk'){
      fill('M0 0L3 -6L14 -7L52 -7Q56 -6 56 5L51 8L9 7L3 5Z',gradient(0,-7,0,7,'#dce4e5','#ffffff','#f9f8ee','#bac3be'))
      line('M2 0L4 -5L21 -5M32 -4L47 -5','#ffffff',2)
      line('M1 0L4 4L30 6','#9ca4a9',.85)
    }else if(tool==='stylus'){
      fill('M0 0Q1 -2 19 -5.7H171Q181 -5 181 0T171 5.7H19Q1 2 0 0Z',
        gradient(0,-6,0,6,'#a5b6c8','#ffffff','#f1f3f4','#a9b7bf','#718491'))
      line('M0 0L6 0','#3c4c55',1.6)
      line('M16 -5L16 5M161 -5V5','#657981',1)
      fill('M163 -5H168V5H163Z',silver)
    }else if(tool==='pen'){
      fill('M0 0L5 -1L21 -5L43 -5V5H21L5 1Z',silver)
      fill('M0 0L4 -1V1Z',s.strokeColor??deep)
      fill('M21 -5H173Q176 -4 176 0T173 5H21Z',black)
      fill('M22 -5H24V5H22Z M131 -5H134V5H131Z M169 -5H172V5H169Z',silver)
      line('M165 -4L160 -8L127 -8L124 -6','#34414e',2.5)
      line('M164 -5L160 -8L127 -8','#becbd0',1.35)
      line('M109 -3H164','#e0f8fa77')
    }else{
      fill('M0 0L5 -3L19 -3V3H5Z',s.strokeColor??'#141f2a')
      fill('M9 -3L18 -7H39V7H18L9 3Z',silver)
      fill('M19 -8H157Q160 -8 160 -5V5Q160 8 157 8H19Z',black)
      fill('M21 -8H25V8H21Z M147 -8H152V8H147Z',gradient(0,-8,0,8,'#238b7e','#97e6d9','#218674'))
      line('M109 -5H145','#dae9f26e')
    }
    c.restore()

    // Index phalanges and nail.
    const index='M151 -21C141 -32 134 -41 118 -50L91 -66C83 -70 75 -70 69 -66L45 -49Q38 -45 32 -34C26 -24 30 -17 36 -17Q46 -16 56 -31L79 -43Q89 -31 101 -25Q117 -14 126 -5Q143 -4 153 -10'
    fill(index,gradient(78,0,154,0,mid,mid,mid+'95',mid+'00'))
    c.save()
    c.clip(curve(index))
    light(107,-44,49,15,sun+'b1',.55)
    light(97,-24,35,13,edge+'d5',.61)
    light(75,-62,20,15,sun+'ee')
    light(48,-42,28,11,sun+'de',-.78)
    light(65,-36,40,7,edge+'c9',-.50)
    c.restore()
    line('M54 -29Q63 -35 79 -43Q89 -31 99 -26',edge+'99',1.25)
    line('M70 -58Q75 -55 77 -49M73 -59Q76 -57 79 -52M46 -42Q50 -41 53 -38',edge+'70')
    nail(31,-28,-.89,15,10)
    // Thumb pad and saddle. Fade the contour towards the wrist.
    light(94,-7,49,20,deep+'e8',.33)
    light(83,20,39,13,deep+'c0',.60)
    const thumb='M185 32C162 10 133 -3 115 -4Q92 -5 71 -23C63 -30 54 -32 46 -27C37 -21 37 -11 43 -3Q50 7 72 20Q91 29 99 45Q119 74 155 94L171 91Q183 61 185 32Z'
    fill(thumb,gradient(98,0,135,0,mid,mid+'74',mid+'00'))
    c.save()
    c.clip(curve(thumb))
    light(118,30,49,23,skinLight+'e0',.7)
    light(92,40,41,9,edge+'df',.86)
    light(75,21,38,7,edge+'b5',.52)
    light(108,55,33,8,edge+'b5',.76)
    light(81,1,52,21,sun+'b6',.54)
    light(53,-5,25,7,edge+'c0',.79)
    light(53,-22,25,14,sun+'c9',.3)
    c.restore()
    line('M95 -8Q86 -10 71 -23C63 -30 54 -32 46 -27C37 -21 37 -11 43 -3',edge+'91',1.2)
    line('M72 3Q77 0 79 -7M74 6Q79 3 81 -3M78 5L81 2',edge+'78')
    nail(48,-28,.54,20,14)
    sleeve(179,64,.73)
  }else{
    const erase=pose==='erase'
    if(erase){
      c.save()
      c.rotate(-.27)
      fill('M-49 -21Q-49 -28 -42 -28H40Q48 -28 48 -20V22Q48 31 40 31H-41Q-49 31 -49 23Z','#21323a')
      fill('M-49 -24Q-49 -31 -42 -31H40Q48 -31 48 -24V16Q48 24 40 24H-41Q-49 24 -49 16Z',gradient(0,-31,0,24,'#467678','#81bcb8','#54908f','#326167'))
      fill('M-46 -24Q-46 -28 -42 -28H38Q43 -28 43 -24V13Q43 18 38 18H-41Q-46 18 -46 13Z',gradient(-46,-27,18,12,'#dff6ee','#99d4ca','#549790'))
      line('M-44 -17L-44 9Q-44 15 -36 15H-28','#feffff88',1.4)
      c.restore()
      c.translate(-28,-17)
      c.rotate(.03)
    }
    const pointing='M0 0C0 -6 6 -10 15 -10L45 -7Q54 -8 64 -5L87 1Q92 -14 111 -9Q121 -14 135 -5Q146 -6 152 0Q173 14 185 37L235 83L176 149Q146 114 124 108Q102 102 84 87Q73 76 58 80Q45 82 35 78C25 74 28 63 38 57Q50 49 65 47Q73 46 76 39Q75 29 63 25L38 18L11 11Q0 8 0 0Z'
    const gripping='M0 0Q6 -11 36 -13Q46 -20 61 -21Q75 -33 90 -24Q107 -31 125 -21Q143 -14 159 2Q172 16 186 35L235 83L176 149Q143 115 126 109Q103 103 84 79Q64 62 49 60L11 58Q-5 56 -4 45Q-2 36 9 35Q26 35 42 27Q60 21 47 19L20 16Q-8 12 0 0Z'
    const base=erase?gripping:pointing
    fill(base,gradient(129,-15,62,90,mid,skinLight,mid,shade,edge))
    c.shadowColor='transparent'
    c.save()
    c.clip(curve(base))
    light(126,65,77,48,skinLight+'ef',.7)
    light(135,76,65,21,mid+'ca',.73)
    light(125,33,70,16,sun+'51',.64)
    light(110,67,68,13,sun+'53',.72)
    light(144,53,41,6,edge+'39',.62)
    light(134,77,30,10,edge+'38',.86)
    light(81,61,48,16,skinLight+'da',.35)
    light(89,37,39,12,edge+'aa',.26)
    if(erase){
      light(36,0,42,15,sun+'e3',-.12)
      light(40,41,54,18,skinLight+'d5',-.05)
      light(97,-17,41,13,sun+'99')
      light(75,19,52,9,edge+'c7',.22)
      light(80,-4,66,8,edge+'75',.29)
      light(100,-16,50,6,edge+'61',.32)
      line('M35 -12Q47 -10 60 -6M61 -21Q80 -19 97 -10M90 -24Q111 -21 119 -17',edge+'ab',1)
      line('M25 6L29 -5M30 6L32 -2M33 42L34 53M36 43V49',edge+'88')
      nail(0,0,-.24,15,10)
      nail(1,41,-.13,17,12)
    }else{
      light(46,1,54,11,sun+'f1',.14)
      light(52,63,27,12,sun+'aa',-.32)
      light(99,0,19,9,sun+'cf',.15)
      light(126,1,13,9,sun+'c3',.35)
      light(147,4,13,8,sun+'ce',.45)
      light(96,24,54,13,skinLight+'de',.32)
      light(103,8,24,7,edge+'8b',.46)
      light(126,2,21,6,edge+'8c',.70)
      light(146,2,17,5,edge+'8b',.63)
      line('M87 1Q97 2 106 9M111 -9Q128 -1 132 6M134 -5Q143 -3 151 5',edge+'ac',1)
      line('M33 -1Q30 3 31 8M36 0Q33 3 34 9M62 2Q59 7 59 14M65 4Q62 7 62 11',edge+'88')
      nail(6,-7,.09,17,12)
      nail(31,68,-.49,18,9)
    }
    c.restore()
    sleeve(152,71,.72)
  }
  c.restore()
}
