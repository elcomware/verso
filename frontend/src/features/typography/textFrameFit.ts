import type {Item,Scene} from '../rendering/scene'

// Natural text is deliberately not clipped. Only an authored fixed frame
// that has overflowed into another visible text slot or the artboard edge
// needs this corrective operation. Intentional overlays that fit their
// own frames and auto-width objects remain untouched.
export function textFrameOverflow(item:Item,scene:Scene):number|undefined{
 const l=item.l
 if(l.kind!=='text'||l.hidden||!item.raw||!l.w||!l.h||item.h<=l.h*scene.h+1)return
 const end=item.y+item.h
 let limit=l.h*scene.h
 let collision=end>scene.h+1
 if(collision)limit=Math.min(limit,scene.h-item.y)
 for(const other of scene.items){
  if(other===item||other.l.id===l.id||other.l.kind!=='text'||other.l.hidden||!other.raw||
   other.y<=item.y||other.y>=end||Math.min(item.x+item.w,other.x+other.w)-Math.max(item.x,other.x)<=1)continue
  collision=true
  limit=Math.min(limit,other.y-item.y-8)
 }
 return collision&&limit>0?limit:undefined
}

// Largest fitting whole-point size with a bounded number of true renderer
// measurements; never increase a size or pretend impossibly small text fits.
export function fitFontSize(nominal:number,limit:number,measure:(size:number)=>number):number|undefined{
 if(!Number.isFinite(nominal)||nominal<=8||!Number.isFinite(limit)||limit<=0)return
 const current=measure(nominal)
 if(!Number.isFinite(current)||current<=limit+.1)return
 let low=8,high=Math.ceil(nominal)-1,best:number|undefined
 while(low<=high){
  const mid=Math.floor((low+high)/2),height=measure(mid)
  if(Number.isFinite(height)&&height<=limit+.1){best=mid;low=mid+1}else high=mid-1
 }
 return best
}
