import type { Recipe } from './recipe'
import { guides } from '../packs/carousels/guides'
import { blankPage, createProject, type Project } from '../projects/model'
import { contrast } from '../brand/brand'
import { compose } from '../rendering/scene'
import { fitArtwork } from '../catalog/artFit'
import type { Field, Layer } from '../layers/layers'

type Slot = [x:number, y:number, w:number, h:number]
type Pair = [en:string, fr:string]
type Point = [x:number, y:number]
const folio = (number:number) => String(number).padStart(2,'0')
const frame = ([x,y,w,h]:Slot) => ({x:x/1080,y:y/1350,w:w/1080,h:h/1350})

// Each side of a join asks for the same coordinate, even when a deck is
// regenerated in the other language. No external illustration or bitmap.
export function ribbons(r:Recipe):Project {
  const { item, locale, paper, ink, accent, secondary, tint, rhythm, pattern, ornament } = r
  const guide = guides[item.name]
  const arrangement = r.layout % 4
  const phase = (r.seed >>> 0) % 37
  const reverse = !!(r.seed & 64)
  const offset = (rhythm-2.5)*32 + phase-18
  const order = (n:number) => ((n + Number(reverse)) % 2 ? -1 : 1)
  const hard = r.style==='bold' || r.style==='modern'
  const pages = Array.from({length:5},(_,i)=>{
    const cover = i===0
    const page = blankPage()
    const layers: Layer[] = []
    const limits: Record<string,number> = {}
    const step = guide.steps[i-1]
    const no = folio(i)
    const heading = cover ? guide.title : [step[0],step[2]]
    const lightText = arrangement===2
    const fg = lightText ? paper : ink
    const bg = lightText ? ink : paper
    const primary = (pattern & 1) ? secondary : accent
    const companion = (pattern & 1) ? accent : secondary
    page.layers = layers
    page.fill = bg
    page.light = contrast(bg,'#000000') > contrast(bg,'#ffffff')
    for(const [j,lang] of (['en','fr'] as const).entries()){
      const title = heading[j]
      const body = cover ? guide.steps.map((s,k)=>folio(k+1)+'   '+s[j*2]).join('\n') : step[j*2+1]
      const caption = [title.replaceAll('\n',' '),body,i===3 ? guide.example[j] : ''].filter(Boolean).join('\n\n')
      Object.assign(page[lang], {title,body,label:item.brand.toUpperCase(),caption,alt:caption})
    }

    function layer(kind:Layer['kind'],name:string,slot:Slot,colour:string,props:Partial<Layer>={}){
      const id = 'part-'+folio(layers.length+1)
      layers.push({id,kind,name,ink:colour,...frame(slot),...props})
      return id
    }
    function text(name:string,words:Field|Pair,slot:Slot,size:number,colour:string,props:Partial<Layer>={}){
      const copy = typeof words==='string' ? {field:words} : {en:words[0],fr:words[1]}
      const id=layer('text',name,slot,colour,{face:r.body,bold:false,leading:1.06,size,...copy,...props})
      limits[id]=slot[3]/1350
    }
    function title(slot:Slot,size:number,colour=fg,align:Layer['align']='left'){
      text('Headline','title',slot,size,colour,{face:r.heading,bold:true,leading:1.01,tracking:-size*(hard ? .04 : .025),align})
    }
    function copy(slot:Slot,size:number,colour=fg,align:Layer['align']='left'){
      text('Guide','body',slot,size,colour,{leading:1.24,tracking:-.7,align})
    }
    function block(slot:Slot,colour:string,angle=0,opacity=1){
      layer('box','Band',slot,colour,{angle,opacity})
    }
    function disc(cx:number,cy:number,d:number,colour:string){
      layer('ellipse','Orbit',[cx-d/2,cy-d/2,d,d],colour)
    }
    function vector(id:number,slot:Slot,colour:string,angle=0){
      layer('element','Emblem',slot,colour,{elementId:id,angle})
    }
    function group(id:string,name:Pair,draw:()=>void){
      const start=layers.length
      draw()
      for(let k=start;k<layers.length;k++){
        layers[k].folderId=id
        layers[k].folderName=name[locale==='fr'?1:0]
      }
    }
    // Overlap the rotated strips inside each bend. The outside ends are
    // perfectly horizontal and flush so two exported PNGs align at 100%.
    function stroke(points: Point[],width:number,colour:string,dy=0){
      for(let k=1;k<points.length;k++){
        const [x,y]=points[k-1], [u,v]=points[k]
        const a=Math.atan2(v-y,u-x)
        const overlap=(index:number)=>{
          const [sx,sy]=points[index], [tx,ty]=points[index+1]
          return width*.5*Math.tan(Math.abs(a-Math.atan2(ty-sy,tx-sx))/2)+.8
        }
        const start=k===1?0:overlap(k-2), end=k===points.length-1?0:overlap(k)
        const span=Math.hypot(u-x,v-y)+start+end
        const cx=(x+u+(end-start)*Math.cos(a))/2
        const cy=(y+v+(end-start)*Math.sin(a))/2
        block([Math.max(0,cx-span/2),cy-width/2+dy,span,width],colour,a*180/Math.PI)
      }
    }
    function masthead(colour=fg){
      text('Imprint','label',[72,60,586,46],32,colour,{bold:true,tracking:2})
      const section:Pair=cover ? ['FOUR STEPS','QUATRE ÉTAPES'] : ['STEP  '+no+' / 04','ÉTAPE  '+no+' / 04']
      text('Chapter',section,[662,60,346,46],29,colour,{face:'Mono',align:'right'})
    }
    function footer(colour=fg){
      const note:Pair=cover ? ['SWIPE TO START','FAITES DÉFILER'] :
        i===4 ? ['SAVE THIS GUIDE','GARDEZ CE GUIDE'] : ['NEXT STEP','ÉTAPE SUIVANTE']
      text('Invitation',note,[73,1239,760,45],29,colour,{tracking:2.4,bold:true})
      if(i===4)vector(121,[945,1221,69,69],colour)
      else vector(30,[816,1207,201,97],colour)
    }
    // A recurring cut-paper detail. The eight ornaments change the outline
    // while the sector symbol and step numbers stay independently editable.
    function stamp(cx:number,cy:number,d:number,colour:string,letter:string){
      group('Stamp',['Step mark','Repère'],()=>{
        const half=d/2
        const mark = [50,57,54,51,60,53,59,56][ornament]
        const scale = ornament===5 ? 1.33 : 1
        const w = d*scale
        if(ornament===0 || ornament===7) {
          disc(cx,cy,d,colour)
          if(ornament===7){
            disc(cx,cy,d*.93,letter)
            disc(cx,cy,d*.87,colour)
          }
        } else {
          vector(mark,[cx-w*.5625,cy-w/2,w*1.125,w],colour,ornament===2?22.5:0)
        }
        if(cover) vector(guide.icon,[cx-d*.24,cy-d*.24,d*.48,d*.48],letter)
        else text('Step',[String(i),String(i)],[cx-half,cy-d*.274,d,d*.633],d*.56,letter,
          {align:'center',face:r.heading,bold:true})
      })
    }
    function bloom(cx:number,cy:number,diameter:number,colour:string){
      group('Print',['Print','Motif'],()=>{
        const count=5+pattern
        const angle=phase*5+rhythm*15
        for(let k=0;k<count;k++){
          const w=diameter*(pattern%3===0 ? .11 : .17)
          layer(pattern%2?'box':'ellipse','Petal',[cx-w/2,cy-diameter/2,w,diameter],colour,
            {angle:((angle+k*180/count)%180)-90})
        }
      })
    }

    if(arrangement===0){
      // Tide. Two flowing ribbons form one wavelength every two pages.
      masthead()
      block([72,131,936,3],ink)
      const y=991+offset*.16
      const amplitude=60+pattern*6+phase*.25
      const crest=order(i)*amplitude
      const x=540+offset*1.08
      const height=(u:number)=>y+crest*Math.cos(Math.PI*(u-54)/972)
      group('Tide',['Rolling wave','Vague'],()=>{
        const points: Point[]=[[0,y+crest]]
        for(let k=1;k<20;k++)points.push([k*54,height(k*54)])
        points.push([1080,y-crest])
        stroke(points,86+rhythm*4,primary)
        stroke(points,12+pattern*2,companion,83)
      })
      stamp(x,height(x),262,ink,paper)
      if(cover) title([65,218,958,519],227,ink,'center')
      else {
        title([65,205,952,259],124)
        copy([73,500,910,270],54)
      }
      footer()
    }else if(arrangement===1){
      // Transit. A stop on a continuous line separates the headline
      // from its instructions. The cover doubles as a route index.
      masthead()
      const x=540+order(i)*(174+offset)
      const y=668
      const lift=54+pattern*6
      const entry=y+order(i)*lift, exit=y-order(i)*lift
      const path:Point[]=[[0,entry],[x-220,entry],[x-85,y],[x+85,y],[x+220,exit],[1080,exit]]
      group('Route',['Route','Trajet'],()=>{
        stroke(path,36,primary)
        stroke(path,11,paper)
        stroke(path,9,companion,49)
        for(const [a,b] of [path[1],path[4]]){
          disc(a,b,60,primary)
          disc(a,b,32,paper)
        }
      })
      bloom(x<540?886:194,y+order(i)*lift*.94,112+phase,companion)
      stamp(x,y,246,ink,paper)
      title([69,158,945,354],cover?158:155)
      copy([75,846,928,309],cover?51:57)
      block([72,1198,936,3],primary)
      footer()
    }else if(arrangement===2){
      // The change in elevation is shared across neighbouring pages.
      // The bold paper cutout lets the type read in a reversed palette.
      const y=350+offset*.2
      const x=540+order(i)*(136+offset)
      const slope=order(i)*(78+pattern*5)
      const route:Point[]=[[0,y+slope],[117,y+slope],[963,y-slope],[1080,y-slope]]
      group('Slash',['Folded stripe','Bande pliée'],()=>{
        stroke(route,135,paper)
        stroke(route,6,paper,-97)
        stroke(route,14,paper,108)
        stroke(route,9,primary)
      })
      masthead()
      const centre=y-slope*(x-540)/423
      stamp(x,centre,287,primary,paper)
      bloom(x<540?860:220,y-slope*((x<540?860:220)-540)/423,107+phase*.65,companion)
      if (cover)title([64,648,950,502],222)
      else {
        title([66,616,950,255],125)
        copy([73,907,921,279],54)
      }
      block([72,1202,936,3],paper,0,.52)
      footer()
    }else{
      // Observatory. A continuous horizon cuts through a set of nested,
      // numbered planets. Two scales of type share the tinted sky.
      block([0,0,1080,533],tint)
      masthead()
      const y=388+offset*.18
      const x=540+order(i)*(133+offset)
      const size=404+phase
      group('Orbit',['Orbits','Orbites'],()=>{
        disc(x,y,size+60,primary)
        disc(x,y,size+51,paper)
        disc(x,y,size+30,secondary)
        disc(x,y,size+18,tint)
        for(let k=0;k<4+pattern;k++){
          const yy=y+(k-(3+pattern)/2)*(14+rhythm)
          block([0,yy,1080,6],k%2?primary:companion)
        }
        disc(x,y,size,primary)
        disc(x,y,size*.85,paper)
      })
      stamp(x,y,size*.82,ink,paper)
      const satellite=x<540?890:190
      bloom(satellite,y-139,145+phase,companion)
      if(cover)title([65,692,952,473],209,ink,'center')
      else{
        title([66,680,952,230],111,ink,'center')
        copy([91,940,898,246],52,ink,'center')
      }
      footer()
    }
    fitArtwork(page,'portrait',limits)
    // The two translations share the same placement. Close excess space
    // below a short title only when neither language needs the second line.
    if(!cover && arrangement!==1) {
      const headline = layers.find(l=>l.field==='title')
      const body = layers.find(l=>l.field==='body')
      if (headline?.h && headline.y!==undefined && body?.y!==undefined) {
        const heights = (['en','fr'] as const).map(lang=>{
          const scene=compose(page,'portrait',lang)
          const item=scene.items.find(a=>a.l.field==='title')
          return item ? item.h/scene.h : 1
        })
        const slack=Math.max(0,headline.h-Math.max(...heights))
        headline.h-=slack
        headline.y+=slack*.45
        body.y-=slack*.55
      }
    }
    return page
  })
  return {...createProject(),pages,locale,format:'portrait',
    name:item.name+' · '+pages[0][locale].title.replaceAll('\n',' ')}
}
