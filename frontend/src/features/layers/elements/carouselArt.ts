import type { ElementAsset, ElementPath } from './elements.ts'

const repeat = (n:number, draw:(i:number)=>string) => Array.from({length:n},(_,i)=>draw(i)).join('')
const picture = (id:number, en:string, fr:string, height:number, paths:ElementPath[]):ElementAsset =>
  ({id,en,fr,category:'Illustrations',width:1080,height,paths})

// A sweep and a mirrored pair of bends share their end tangent and five
// progressively thinner bands of ink. Closed outlines keep the joins flush.
function track(intro:boolean):ElementPath[] {
  return [55,39,25,15,7].map((r,i)=>{
    const d = intro ?
      'M0 '+(461-r)+'C340 '+(461-r)+' 414 '+(146-r)+' 843 '+(146-r)+'Q1009 '+(146-r)+' 1080 '+(226-r)+
      'v'+(2*r)+'Q1009 '+(146+r)+' 843 '+(146+r)+'C414 '+(146+r)+' 340 '+(461+r)+' 0 '+(461+r)+'Z' :
      'M0 '+(60-r)+'C156 '+(236-r)+' 321 '+(460-r)+' 540 '+(460-r)+'S924 '+(236-r)+' 1080 '+(60-r)+
      'v'+(2*r)+'C924 '+(236+r)+' 759 '+(460+r)+' 540 '+(460+r)+'S156 '+(236+r)+' 0 '+(60+r)+'Z'
    return {d,opacity:[.035,.05,.07,.1,1][i]}
  })
}
const windows = (x:number,y:number,n:number,m:number,dx=38,dy=56) =>
  repeat(m,j=>repeat(n,i=>'M'+(x+i*dx)+' '+(y+j*dy)+'v27h15v-27z'))
const academy:ElementPath[]=[
  {d:'M0 220L152 146L304 220H280V520H0Z'+windows(35,266,6,4),tone:.12},
  {d:'M777 240L935 168L1080 236V520H797V240Z'+windows(835,277,6,4),tone:.21},
  {d:'M437 201V98H469V74H471Q477 27 540 22Q603 27 609 74H611V98H643V201Z'+windows(472,119,4,1,40)},
  {d:'M540 8V24M469 83H611M424 103H656',stroke:10},
  {d:'M245 274L540 144L835 274Z M256 290H824V471H256Z'+repeat(8,i=>'M'+(293+65*i)+' 310v161h29V310Z')+
    'M244 475H836V490H244ZM221 495H859V508H221ZM202 513H878V520H202Z'},
  {d:'M304 259L540 161L778 259Z',tone:.25},
  {d:'M341 251L540 172L743 251Z'},
  {d:'M527 216A13 13 0 1 1 553 216A13 13 0 1 1 527 216Z',tone:.72},
]
const promenade:ElementPath[]=[
  {d:'M0 127L540 10L1080 127V144H0Z'},
  {d:'M67 124L540 23L1013 124Z',tone:.24},
  {d:'M141 116L540 33L939 116Z'},
  {d:'M0 155H1080V390H0Z'+repeat(9,i=>'M'+(24+120*i)+' 376h72V230a36 36 0 0 0 -72 0Z')},
  {d:repeat(9,i=>'M'+(24+120*i)+' 260h72v-7h-72Z M'+(56+120*i)+' 192h8v65h-8Z')},
  {d:'M0 159H1080V174H0Z M0 377H1080V390H0Z',tone:.2},
]

// Draw in stem coordinates so every leaf turns toward its own light source.
function shoot(x:number,y:number,dx:number,dy:number,leaves:number):ElementPath[] {
  const len=Math.hypot(dx,dy)
  const at=(t:number,b:number=0)=> Math.round(x+dx*t-b*dy/len)+' '+Math.round(y+dy*t+b*dx/len)
  const paths:ElementPath[]=[{d:'M'+at(0)+'L'+at(.97),stroke:8}]
  for(let i=0;i<leaves;i++){
    const t=i/(leaves+2), width=(.86-.49*t)*len*.38*(i%2?-1:1)
    const d='M'+at(t)+'Q'+at(t+.24,width*.18)+' '+at(t+.22,width)+'Q'+at(t-.04,width*.78)+' '+at(t)
    paths.push({d,tone:i%2?.17:0})
    paths.push({d:'M'+at(t)+'L'+at(t+.17,width*.68),stroke:3,tone:.65})
  }
  paths.push({d:'M'+at(.69)+'Q'+at(.83,43)+' '+at(1)+'Q'+at(.83,-43)+' '+at(.69)})
  return paths
}
const vessels:ElementPath[]=[
  {d:'M193 288C193 135 326 175 326 63H308V34H528V63H510C510 181 624 115 624 288Q624 389 548 453H267Q193 389 193 288Z',
    gradient:[199,238,588,236,.34,-.18]},
  {d:'M314 47H522M321 81H517M340 158H523',stroke:5,tone:.62},
  {d:repeat(7,i=>'M'+(309+i*36)+' 119l18 26 18-26'),stroke:5,tone:.85},
  {d:'M738 225C738 161 812 163 812 73H889C889 163 964 161 964 225V453H738Z',gradient:[742,219,949,219,.31,-.21]},
  {d:'M799 63H901V84H799Z M769 239H931V375H769Z',tone:.5},
  {d:'M823 273L879 332H823ZM847 273L905 332V273Z'},
  {d:'M738 401H963M738 419H963',stroke:5,tone:.45},
  {d:'M12 277H367Q345 416 238 432H142Q36 416 12 277Z',gradient:[60,264,344,402,.05,-.56]},
  {d:'M137 432H242V453H137Z',tone:-.25},
  {d:'M23 295H356M28 308H351',stroke:4,tone:.66},
  {d:'M440 273H815Q794 420 673 433V453H583V433Q461 420 440 273Z',gradient:[463,283,761,415,.48,.03]},
  {d:'M446 283H812',stroke:6,tone:-.2},
  {d:repeat(10,i=>'M'+(471+i*31)+' 306l17 22 14-22Z')},
  {d:'M0 459H1080V474H0Z'},
]
const valley:ElementPath[]=[
  {d:'M0 326L238 119L349 222L587 28L649 104L680 92L841 246L917 198L1080 326V520H0Z',tone:.44},
  {d:'M587 28L545 117L574 105L517 202L639 91L632 142L680 92L649 104Z M238 119L205 209L266 145Z',tone:.85},
  {d:'M0 241L106 269L242 225L512 346L688 276L856 288L1021 203L1080 227V520H0Z',tone:.21},
  {d:'M0 335Q235 262 591 388Q925 264 1080 320V520H0Z',tone:.02},
  {d:'M0 418C165 344 614 492 1080 342V520H0Z',tone:-.29},
  {d:'M536 397Q321 419 521 440T527 491L493 520H637Q782 454 578 442T536 397Z',tone:.72},
  ...[0,1].map(j=>({d:repeat(7,i=>{
    const x=j===0?87+i*49:994-i*53, y=(j===0?207:187)+i*23+(i%2)*25
    return 'M'+x+' '+y+'l-51 89h19l-33 48h56v25h17v-25h56l-33-48h17Z'
  }),tone:-.48})),
]
const dataPlot:ElementPath[]=[
  {d:repeat(18,i=>'M'+(21+i*59)+' 38V490'),dash:[6,15],opacity:.39,stroke:3},
  {d:repeat(18,i=>{
    const v=[139,167,123,184,217,199,139,158,219,198,270,347,302,241,301,355,390,444][i]
    return 'M'+(4+i*59)+' 490v-'+v+'h35v'+v+'Z'
  }),gradient:[4,50,4,490,.49,-.24]},
  {d:'M12 320L279 219L442 294L642 99L770 184L1048 23M975 19L1048 23L1018 91',stroke:9,tone:-.28},
  {d:'M0 503H1080V513H0Z'},
]

export const carouselArt: ElementAsset[]=[
  picture(203,'Route opening','Départ du parcours',520,track(true)),
  picture(204,'Route bend','Virage du parcours',520,track(false)),
  picture(205,'Plotting grid','Trame de points',1350,[
    {d:repeat(25,i=>'M'+(24+43*i)+' 20V1330'),stroke:4,dash:[1,42]},
  ]),
  picture(206,'Campus skyline','Façade du campus',520,academy),
  picture(207,'Reading room arcade','Arcades de la bibliothèque',390,promenade),
  picture(208,'Herb garden','Jardin aromatique',520,[
    ...shoot(299,512,-216,-289,6), ...shoot(278,480,86,-443,8),
    ...shoot(497,480,101,-292,6), ...shoot(780,512,-46,-476,9), ...shoot(795,470,234,-270,7),
    {d:'M0 451Q540 495 1080 451V520H0Z',tone:-.19},
  ]),
  picture(209,'Glazed stoneware','Grès émaillé',480,vessels),
  picture(210,'Alpine pass','Col des Alpes',520,valley),
  picture(211,'Order volume','Volume de commandes',520,dataPlot),
  picture(212,'Folded fan','Éventail plissé',520,
    Array.from({length:18},(_,i)=>({
      d:'M0 '+(204+i*11)+'C303 '+(204+i*11)+' 340 '+(8+i*23)+' 540 '+(8+i*23)+'S788 '+(204+i*11)+' 1080 '+(204+i*11),
      stroke: i<6?5:10, tone:.4-i*.04,
    }))),
]
