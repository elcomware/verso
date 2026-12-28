import type { ElementAsset, ElementPath } from './elements.ts'

const plate = (id:number,en:string,fr:string,width:number,height:number,paths:ElementPath[]):ElementAsset =>
  ({id,en,fr,category:'Illustrations',width,height,paths})
const repeat = (count:number,path:(n:number)=>string)=>Array.from({length:count},(_,i)=>path(i)).join('')

// The stop positions are shared with the guides. The road and the numbered
// markers are separate, so the route can be reused without its original copy.
const road='M54 27 C54 135 172 155 172 257 S54 395 54 487 S172 619 172 717 Q172 785 190 806'
const line='M78 6 V103 Q78 220 204 220 H730 Q878 220 878 337 Q878 454 730 454 H206 Q78 454 78 571 Q78 688 202 688 H745 Q878 688 878 805 Q878 888 804 888'

export const infographicArt:ElementAsset[]=[
  plate(223,'Winding trail','Sentier sinueux',226,840,[
    {d:road,stroke:52,opacity:.23},{d:road,stroke:40,opacity:.14},{d:road,stroke:4,tone:1},
  ]),
  plate(224,'Four stops','Quatre étapes',956,896,[{d:line,stroke:10},
    {d:'M804 861a17 17 0 1 0 .01 34a17 17 0 1 0 -.01 -34'}]),
  plate(225,'Graph paper','Papier quadrillé',1080,1080,[
    {d:repeat(23,i=>'M'+(i+1)*45+' 0v1080M0 '+(i+1)*45+'h1080'),stroke:1.6,opacity:.22},
    {d:repeat(5,i=>'M'+(i+1)*180+' 0v1080M0 '+(i+1)*180+'h1080'),stroke:2,opacity:.28},
  ]),
  plate(226,'Rising flight','Escalier',198,198,[
    {d:repeat(3,i=>'M'+(i*38+5)+' '+(193-i*38)+'h38v-38h38v-38h38v-38'),stroke:6},
  ]),
  plate(227,'Fork and join','Embranchement',970,670,[
    {d:'M485 1v35H265v49 M265 505v136 M545 296H750v74 M750 521v120',stroke:5},
    {d:'M253 77h24l-12 20z M253 637h24l-12 20z M738 637h24l-12 20z M738 360h24l-12 20z'},
  ]),
  plate(228,'Decision tile','Losange de décision',552,402,[
    {d:'M276 4L548 201L276 398L4 201Z',tone:1},
    {d:'M276 4L548 201L276 398L4 201Z',stroke:5},
  ]),
  plate(229,'Harvest basket','Panier de récolte',100,100,[
    {d:'M5 40H95L79 87H21ZM30 40L46 12M70 40L54 12M27 53L33 75M50 53V75M73 53L67 75',stroke:5},
  ]),
  plate(230,'Seed bed','Semis',100,100,[
    {d:'M7 60H93V90H7Z M8 73H92M50 60V38Q51 12 88 11Q86 40 50 38Q17 39 12 15Q49 15 50 38',stroke:5},
  ]),
]
