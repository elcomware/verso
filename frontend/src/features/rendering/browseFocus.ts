// Prefer the real dominant authored headline in a display-only crop. A
// fitted browse image is not the complete export; full preview is separate.
import {formatInfo,type Format,type Locale,type Page} from '../projects/model.ts'
const center={x:'50%',y:'50%'}
const unit=(n:number)=>Math.max(0,Math.min(1,n))
const percent=(n:number)=>Math.round(unit(n)*100)+'%'
export function browseFocus(page:Pick<Page,'layers'>,format:Format,lang:Locale) {
  const [,height]=formatInfo(format)
  const eligible=(page.layers??[]).filter(l=>l.kind==='text'&&!l.hidden&&l.opacity!==0&&
    typeof l.x==='number'&&typeof l.y==='number'&&Number.isFinite(l.x)&&Number.isFinite(l.y)&&
    typeof l.size==='number'&&Number.isFinite(l.size)&&l.size>0&&!!(l[lang]?.trim()||l.field==='title'))
  const largest=Math.max(0,...eligible.map(l=>l.size!))
  if(!largest)return center
  const titles=eligible.filter(l=>l.size!>=largest*.8)
  const positions=titles.map(l=>{
    const w=l.w??.3
    const lines=Math.max(1,(l[lang]||'').split('\n').length)
    const h=l.h??l.size!/height*(l.leading??1.15)*lines
    // Anchor left and right aligned title edges; centring an edge-aligned
    // title can crop its first/last character on landscape-to-card crops.
    const x=l.x!+(l.align==='center'?w/2:l.align==='right'?w:0)
    return {x:unit(x),y:unit(l.y!+h/2)}
  })
  return {x:percent(positions.reduce((n,p)=>n+p.x,0)/positions.length),y:percent(positions.reduce((n,p)=>n+p.y,0)/positions.length)}
}
