import { contrast } from '../brand/brand'
import type { Recipe } from './recipe'
import { blankPage, createProject, type Project } from '../projects/model'
import type { Field, Layer } from '../layers/layers'
import { fitArtwork } from '../catalog/artFit'
import { sections } from '../packs/sections'
import { stories } from '../packs/posts/stories'

type Slot = [x:number, y:number, w:number, h:number]
const frame = ([x,y,w,h]:Slot) => ({ x:x/1080, y:y/1350, w:w/1080, h:h/1350 })
const tau = 2*Math.PI

// Keep every part of the print editable. The designer can move the whole
// drawing as a group or adjust a single petal, tile, contour or dot.
export function posters(r:Recipe):Project {
  const { item, locale, paper, ink, accent, secondary, tint, pattern, ornament, rhythm } = r
  const story = stories[sections[item.name].image]
  const layout = r.layout % 4
  const lang = locale==='fr' ? 1 : 0
  const page = blankPage()
  const layers:Layer[] = []
  const limits:Record<string,number> = {}
  page.layers = layers
  page.fill = paper
  page.light = contrast(paper,'#000000') > contrast(paper,'#ffffff')
  for(const key of ['en','fr'] as const){
    const [title,body,section,more] = story[key]
    const headline = title.replaceAll('\n',' ')
    page[key] = { label:item.brand, title, body, footer:section.toUpperCase(),
      caption:[headline,body,more].join('\n\n'), alt:headline+' — '+body }
  }

  function text(field:Field, slot:Slot, size:number, align:Layer['align']='left', colour=ink){
    const title = field==='title', folio = field==='footer'
    const name = {label:['Brand','Marque'],title:['Headline','Titre'],
      body:['Subheading','Sous-titre'],footer:['Section','Rubrique']}[field][lang]
    layers.push({id:field,kind:'text',field,name,...frame(slot),size,align,ink:colour,
      face:title?r.heading:folio?'Mono':r.body,
      bold:title?!['Display','PlayfairDisplay','CormorantGaramond'].includes(r.heading):field==='label',
      leading:title?.99:1.14, tracking:title?-size*.04:folio?2:0})
    limits[field] = slot[3]/1350
  }
  const names = [['Contour','Courbe'],['Screen','Trame'],['Bloom','Floraison'],['Mosaic','Mosaïque']][layout]
  function mark(kind:'box'|'ellipse',slot:Slot,colour:string,angle=0){
    const n = layers.length+1
    layers.push({id:'print-'+n,kind,name:names[lang]+' '+n,folderId:'print',folderName:names[lang],
      ...frame(slot),ink:colour,angle})
  }
  function oval(x:number,y:number,w:number,h:number,colour:string,angle=0){
    mark('ellipse',[x-w/2,y-h/2,w,h],colour,angle)
  }
  const phase = (r.seed%997)/997*tau
  const drift = (r.seed&1)?1:-1
  const primary = (pattern&1)?secondary:accent
  const other = (pattern&1)?accent:secondary
  const spot = [ink,primary,other][ornament%3]
  if(layout===0){
    // A vibrating contour print, built from eccentric, progressively rotated ellipses.
    const count = 15+rhythm*2
    for(let i=0;i<count;i++){
      const t = i/count
      const orbit = phase+t*(1+pattern*.2)*tau
      const x = 540+Math.cos(orbit)*t*(90+15*ornament)
      const y = 832+Math.sin(orbit)*t*102
      const colour = i%2 ? paper : i<count*.36 ? ink : i<count*.72 ? primary : other
      oval(x,y,960-875*t,548-495*t,colour,drift*(t*ornament*7-7))
    }
    text('label',[60,42,506,60],43)
    text('footer',[575,55,445,40],26,'right')
    text('title',[53,140,970,388],195)
    text('body',[60,1160,928,142],50)
  }else if(layout===1){
    // A coarse halftone. Wave angle, troughs and ink changes vary independently.
    const theta = pattern*Math.PI/8
    const skew = ornament*Math.PI/6
    for(let y=0;y<6;y++)for(let x=0;x<9;x++){
      const u = Math.cos(theta)*x+Math.sin(theta)*y
      const v = Math.cos(skew)*y-Math.sin(skew)*x
      const wave = Math.cos(phase+u*(.6+rhythm*.19)+Math.sin(v))
      const d = 59+wave*45
      const colour = Math.cos(v*.84+phase)>0 ? ink : wave<.08 ? other : primary
      oval(108+108*x,194+108*y,d,d,colour)
    }
    text('label',[54,44,458,62],46)
    text('footer',[530,56,494,46],29,'right')
    mark('box',[55,836,970,4],ink)
    text('title',[48,872,600,425],201)
    text('body',[684,897,338,365],46)
  }else if(layout===2){
    // Two offset whorls around a contrasting centre.
    const count = 8+rhythm*2
    const cx=540,cy=496
    for(const row of [0,1]){
      const radius = row?117:190
      const width = row?168:286
      for(let i=0;i<count;i++){
        const angle = phase+tau*(i+row*.5)/count
        const x=cx+radius*Math.cos(angle), y=cy+radius*Math.sin(angle)
        const rotation = (angle*180/Math.PI+drift*(5+pattern*6)+720)%180
        const colour = row ? i%(ornament+2)===0?other:paper : i%2?primary:ink
        oval(x,y,width,(row?33:66)+ornament*7,colour,rotation)
      }
    }
    oval(cx,cy,152,152,other)
    oval(cx,cy,59+rhythm*8,59+rhythm*8,spot===other?ink:spot)
    text('label',[80,38,920,84],68,'center')
    text('footer',[80,847,920,44],29,'center')
    text('title',[57,907,966,258],130,'center')
    text('body',[127,1190,826,108],43,'center')
  }else{
    // Constructivist tiles cut from three inks. Each disc can be pulled
    // away from its mask to reveal the full form underneath.
    const colours=[ink,primary,other,tint]
    for(let j=0;j<3;j++)for(let i=0;i<4;i++){
      const x=60+i*240, y=468+j*240
      const n=(i+rhythm*j+Math.floor(phase))%4
      const tile=(i*(pattern+1)+j*(ornament+1)+r.seed)%8
      const base=colours[n], print=colours[(n+1)%4]
      mark('box',[x,y,240,240],base)
      oval(x+120,y+120,240,240,print)
      if(tile<4){
        const cut:Slot = tile<2 ? [x+tile*120,y,120,240] : [x,y+(tile-2)*120,240,120]
        mark('box',cut,base)
      }else{
        const diameter=tile===4?44:tile===5?98:tile===6?145:188
        oval(x+120,y+120,diameter,diameter,(i+j)%2?paper:base)
      }
    }
    text('title',[51,51,966,381],191)
    text('label',[60,1215,416,78],48)
    text('body',[513,1217,505,102],36)
    text('footer',[61,1280,415,43],25)
  }
  fitArtwork(page,'portrait',limits)
  return {...createProject(),format:'portrait',locale,pages:[page],
    name:item.brand+' · '+page[locale].title.replaceAll('\n',' ')}
}
