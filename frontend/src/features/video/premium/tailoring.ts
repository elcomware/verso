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
  tint(c,person,'body')
  return c.canvas
}
