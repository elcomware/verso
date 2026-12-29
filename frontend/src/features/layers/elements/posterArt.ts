import type { ElementAsset } from './elements.ts'

// Single-ink illustrations. Each object carries its own lights, midtones and
// shadows, so changing its colour preserves the detail in the drawing.
type Path = ElementAsset['paths'][number]
const tone = (d:string,tone=0,opacity=1):Path=>({d,tone,opacity})
const line = (d:string,stroke:number,tone=0,opacity=1):Path=>({d,stroke,tone,opacity})
const wash = (d:string,...gradient:[number,number,number,number,number,number]):Path=>({d,gradient})
const repeat = (n:number,make:(i:number)=>string)=>Array.from({length:n},(_,i)=>make(i)).join('')
const oval = (x:number,y:number,w:number,h=w)=>`M${x-w} ${y}a${w} ${h} 0 1 0 ${2*w} 0a${w} ${h} 0 1 0 ${-2*w} 0Z`
const asset = (id:number,en:string,fr:string,width:number,height:number,paths:Path[]):ElementAsset=>
  ({id,category:'Illustrations',en,fr,width,height,paths})

function citrus(){
  const point=(r:number,a:number)=>[Math.round(160+r*Math.cos(a)),Math.round(160+r*Math.sin(a))].join(' ')
  const wedges=repeat(10,i=>{
    const from=i*Math.PI/5,to=from+Math.PI/5
    return `M${point(16,from+.18)}L${point(118,from+.025)}Q${point(139,from+.025)} ${point(139,from+.14)}A139 139 0 0 1 ${point(139,to-.14)}Q${point(139,to-.025)} ${point(118,to-.025)}L${point(16,to-.18)}Z`
  })
  const pulp=repeat(10,i=>repeat(8,j=>{
    const a=(i+(j+1)/9)*Math.PI/5
    return `M${point(32+(j*17+i*3)%36,a)}L${point(109+(j*7+i)%18,a)}`
  }))
  return asset(214,'Citrus wheel','Tranche d’agrume',320,320,[
    wash(oval(160,160,160),40,40,290,255,.35,-.27),
    tone(oval(160,160,149),.89),
    wash(wedges,20,290,273,80,-.08,.29),
    line(pulp,3,.85,.48),line(wedges,1,.37),
    line(repeat(70,i=>`M${point(154,i*.08976)}l1 1`),2,.7,.63),
    tone(oval(160,160,10),.69),
  ])
}

export const posterArt:ElementAsset[]=[
  asset(213,'Coffee and saucer','Café et soucoupe',400,320,[
    wash(oval(200,243,197,74),12,192,380,291,.44,-.35),
    line(oval(200,240,183,62),3,.81,.77),
    tone(oval(207,245,123,37),-.66,.46),
    line('M272 144C384 75 396 209 284 214',24,-.22),
    line('M279 138C387 78 380 203 302 205',5,.54),
    wash('M64 125C66 211 106 255 144 257V267Q181 280 222 267V257C272 248 303 196 303 125Z',81,125,282,158,.6,-.32),
    line('M91 175Q184 218 281 175M98 189Q184 229 273 189M110 206Q184 238 259 206',3,.81,.85),
    wash(oval(183,125,120,43),70,91,274,168,.31,.95),
    tone(oval(183,125,110,35),-.44),
    tone(oval(183,133,103,27),-.73),
    line('M88 130Q106 110 187 111M245 149Q274 143 279 132',4,.52),
    ...[0,1,2].map(i=>line(`M${141+i*38} 100c38 -34 -29 -45 4 -89`,6,.51,.65)),
  ]),
  citrus(),
  asset(215,'Pump dispenser','Flacon pompe',200,400,[
    wash('M65 92H127V119C127 137 185 135 185 178V371Q185 398 156 398H40Q11 398 11 371V178C11 136 65 137 65 119Z',11,200,181,200,.43,-.47),
    tone('M29 186H168V334H29Z',.92),
    line('M41 193H156M41 326H156',2,-.4),
    tone('M99 207C99 207 73 244 73 256A26 26 0 0 0 125 256C125 244 99 207 99 207Z',-.25),
    line('M84 252Q84 268 95 270',4,.73),
    line('M67 300H131M82 309H116',3,-.52),
    line('M34 166Q42 155 58 152M29 353V369',7,.86,.83),
    wash('M58 69H134V120H58Z',59,73,134,73,.22,-.72),
    line(repeat(11,i=>'M'+(63+i*6)+' 76V113'),2,.84,.55),
    tone('M84 25H108V69H84Z',-.57),
    wash('M65 3H181L197 30H182L174 22H123V38H65Z',71,2,161,39,.18,-.75),
  ]),
  asset(216,'Thrown stoneware','Bol en grès',400,260,[
    wash('M5 61Q13 192 133 224V246Q200 267 267 246V224Q387 192 395 61Z',32,99,348,211,.47,-.36),
    line('M135 228Q200 245 265 228',5,-.37),
    line(repeat(7,i=>`M${17+i*4} ${91+i*10}Q200 ${188+i*9} ${383-i*4} ${91+i*10}`),2,.88,.78),
    tone(oval(200,61,195,59),.72),
    wash(oval(200,61,182,49),200,22,200,117,-.54,.54),
    line('M60 78Q200 32 340 78M79 87Q200 48 321 87M104 97Q200 62 296 97',2,.82,.65),
    line('M63 160Q172 226 299 183',4,.74,.61),
  ]),
  asset(217,'Paper glider','Avion en papier',400,290,[
    wash('M1 145L398 2L291 284L157 199L116 270L107 169Z',39,68,285,209,.61,-.14),
    tone('M107 169L398 2L116 270Z',-.28),
    tone('M142 189L398 2L291 284Z',.21),
    tone('M116 270L142 189L176 210Z',-.58),
    line('M6 145L393 5L143 189L286 281',2,.93),
    { ...line('M271 263L367 53',2,-.46), dash:[7,5] },
  ]),
  asset(218,'Stage microphone','Micro de scène',260,400,[
    wash('M112 286H148V361H112Z',113,290,148,290,.48,-.53),
    wash('M93 351H167L245 380V395H15V380Z',33,352,221,395,.4,-.53),
    line('M23 381H237',4,.73),
    line('M23 150V191A107 107 0 0 0 237 191V150',18,-.12),
    line('M18 153V191A112 112 0 0 0 242 191V153',3,.67),
    wash('M50 82A80 80 0 0 1 210 82V186A80 80 0 0 1 50 186Z',50,41,195,123,.55,-.26),
    line(repeat(9,i=>`M${i===0?96:78} ${37+i*23}H116M144 ${37+i*23}H${i===0?164:182}`),11,-.7),
    line('M130 26V233',6,.76),
    tone(oval(23,150,20)+oval(237,150,20),-.54),
    tone(oval(23,150,9)+oval(237,150,9),.59),
  ]),
  asset(219,'Workshop chair','Chaise en bois',320,400,[
    line('M93 33L90 173L77 340M272 38L276 171L292 337',18,-.38),
    line('M97 32L94 174M276 40L280 172',3,.49),
    line(repeat(6,i=>`M${119+26*i} ${44+2*i}l-3 123`),9,-.24),
    wash('M77 16Q182 -6 291 30V69Q168 36 77 62Z',78,33,286,41,.29,-.32),
    line('M87 30Q187 10 282 42M87 39Q187 19 282 51',2,.55,.78),
    line('M42 217L20 370M229 242L250 387',21,-.16),
    line('M37 220L15 367M225 242L245 386',3,.57),
    line('M35 287L78 247M239 302L284 256',11,-.29),
    wash('M20 196L93 152L293 171V196L231 249L20 225Z',49,192,263,231,.06,-.51),
    wash('M20 196L93 152L293 171L231 220Z',69,153,222,218,.16,.42),
    line('M40 193L226 213L278 173M53 185L218 202M77 171L215 185',2,.73),
  ]),
  asset(220,'Dove in flight','Envol de colombe',400,340,[
    wash('M145 197Q90 137 118 10Q194 43 224 134L275 160L201 228Z',123,17,201,211,.69,-.52),
    wash('M8 311L140 207C102 200 42 138 13 49C73 90 161 60 235 159C273 151 292 107 321 106Q349 101 358 130L393 147L355 151C317 165 312 248 196 252L44 334L68 292Z',36,70,263,254,.83,.04),
    line(repeat(6,i=>`M${45+i*19} ${85+i*12}Q${77+i*15} ${153+i*10} ${156+i*11} ${171+i*7}`),3,-.26,.54),
    line('M47 300L159 227M74 316L174 235M297 164Q337 123 351 139',3,-.21,.59),
    tone(oval(336,129,5),-.76),
  ]),
  asset(221,'Architectural model','Maquette architecturale',400,320,[
    wash('M3 257L188 188L396 234L217 318Z',117,214,205,311,-.46,.53),
    tone('M48 140L190 94L190 209L48 260Z',.54),
    tone('M48 140L138 55L281 11L190 94Z',.82),
    wash('M138 55L281 11L354 94L218 148Z',169,87,272,40,-.63,.24),
    tone('M48 140L138 55L218 148V294L48 260Z',.39),
    wash('M218 148L354 94V236L218 294Z',218,115,347,167,-.13,-.45),
    tone('M91 269V160L171 175V284Z',-.68),
    tone('M91 269V160L120 166V257Z',-.29),
    line(repeat(8,i=>`M${230+i*16} ${154-i*6.4}v121`),5,.61,.81),
    line('M40 145L138 55L223 153L363 96L281 11L138 55',5,.9),
    line('M23 134V257M15 140H32M15 253H32M373 90V232M366 96H380M366 229H380',1,.49),
  ]),
  asset(222,'Tidal inlet','Crique au soleil',500,265,[
    wash('M0 41H500V265H0Z',250,42,250,244,.49,-.42),
    tone('M0 24L47 9L132 37L162 46H0ZM308 49L390 22L424 27L500 1V49Z',-.13),
    line(repeat(20,i=>`M${268+Math.round(36*Math.sin(i*4))} ${54+i*7}h${53+(i*19)%60}`),3,.95,.74),
    tone('M0 65L94 84L173 138L228 153L243 165H0Z',-.25),
    tone('M500 130L467 135L415 180L354 199L317 209H500Z',-.45),
    wash('M0 145L62 155L138 208L193 222L253 265H0Z',30,151,73,253,-.32,-.71),
    line('M0 168H234M326 213H500M92 63H236M409 93H476M257 238H335',2,.77,.65),
    tone('M174 95H224L210 102H179ZM177 91L201 53V91ZM204 91V65L219 91Z',.97),
  ]),
]
