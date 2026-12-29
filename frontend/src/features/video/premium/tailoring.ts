import {tint} from './materials'
import type {Character} from '../characters/parts'
import {surface} from './surface'
import {mix} from './motion'

// Cross-sections (station, inside seam, outside seam) along each sleeve.
// Unwrap once at wardrobe change, then drape the fabric over the two bones.
const adaSleeve=[[444,266,272],[472,254,269],[560,241,268],[649,231,270],
  [716,215,276],[762,211,273],[824,198,257],[910,176,239],[964,162,229],[981,163,223]]
const eliSleeve=[[457,638,673],[498,631,693],[590,626,716],[697,631,742],
  [746,638,754],[793,639,752],[860,615,737],[913,593,710],[957,577,680],[979,613,651]]
export function bolt(source:HTMLImageElement,person:Character){
  const c=surface(160,640,true),a=person.look.edition==='ada'
  const bands=a?adaSleeve:eliSleeve
  for(let y=0,i=0;y<640;y++){
    const h=mix(bands[0][0],bands[bands.length-1][0],y/640)
    while(i+2<bands.length&&h>bands[i+1][0])i++
    const p=bands[i],q=bands[i+1],f=(h-p[0])/(q[0]-p[0])
    const l=mix(p[1],q[1],f),r=mix(p[2],q[2],f)
    c.drawImage(source,600+l,50+h,r-l,1,0,y,160,1)
  }
  // The original book pose bunches the cloth at Eli's wrist. Weave in
  // uncreased material before wrapping, so those shadows do not form rings.
  if(!a){
    c.save()
    c.globalAlpha=.66
    c.drawImage(c.canvas,0,67,160,205,0,333,160,265)
    c.restore()
  }
  tint(c,person,'body')
  // The knit cuff shares the same continuous mesh, including its end cap.
  c.fillStyle='#0a1514';c.fillRect(0,596,160,5)
  c.fillStyle='#ead6ba';c.fillRect(0,601,160,39)
  for(let i=0;i<160;i+=7){
    c.fillStyle='#5c372b44';c.fillRect(i,601,1.7,39)
    c.fillStyle='#fff9d855';c.fillRect(i+2,601,1.5,39)
  }
  return c.canvas
}
