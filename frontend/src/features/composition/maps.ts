import { contrast } from '../brand/brand'
import { fitArtwork } from '../catalog/artFit'
import type { Field, Layer } from '../layers/layers'
import { guides } from '../packs/carousels/guides'
import { blankPage, createProject, type Project } from '../projects/model'
import { compose } from '../rendering/scene'
import type { Recipe } from './recipe'

type Rect = [x:number, y:number, w:number, h:number]
type Pair = [en:string, fr:string]
type Words = Pair | Field

// Sector-specific pictograms are bundled asset IDs, one per guide step.
const pictograms: Record<string,[number,number,number,number]> = {
  'Hotel essentials': [122,103,104,130],
  'Studio collection': [122,98,75,113],
  'Campus life': [115,65,113,116],
  'Field to table': [73,99,129,118],
  'The ritual': [70,69,76,72],
  'Inside the studio': [116,82,81,75],
  'Field report': [118,69,71,77],
  'Learning together': [114,116,115,113],
  'Open house': [108,106,64,116],
  'Summit series': [91,92,113,123],
  'Trail journal': [119,118,130,120],
  'Design practice': [73,107,134,87],
  'Product pulse': [134,86,88,113],
  'Sunday fellowship': [96,73,77,106],
  'Business briefing': [87,129,88,85],
}

// Layout coordinates belong to the portrait artboard. The saved result contains
// only editable project layers and folders, with no dependency on the recipe.
export function maps(r:Recipe):Project {
  const {item, locale, paper, ink, accent, secondary, tint, rhythm, ornament, pattern} = r
  const {title, steps, icon, example} = guides[item.name]
  const page = blankPage()
  const layers:Layer[] = []
  const limits:Record<string,number> = {}
  const centered = new Set<string>()
  const diagram = r.kind === 'diagram'
  const lang = locale === 'en' ? 0 : 1
  const folio = (i:number) => String(i+1).padStart(2,'0')
  const colors = [accent,secondary,ink]
  const color = (i:number) => colors[(i + (r.seed % 3)) % 3]
  const marker = [50,60,51,53,54,59,57,48][ornament]
  page.layers = layers
  page.fill = paper
  page.light = contrast(paper,'#000000') > contrast(paper,'#ffffff')

  for(const [j,key] of (['en','fr'] as const).entries()){
    const heading = title[j].replaceAll('\n',' ')
    const body = steps.map((s,i)=>[folio(i)+'  '+s[j*2],s[j*2+1]].join('\n')).join('\n\n')
    const caption = [heading,body].join('\n\n')
    Object.assign(page[key],{title:heading, label:item.brand.toUpperCase(), body, caption, alt:caption})
  }

  let group = -1
  function layer(name:string,kind:Layer['kind'],[x,y,w,h]:Rect,opts:Partial<Layer>){
    const id = 'Map-'+(layers.length+1)
    const folder = group < 0 ? {} : {
      folderId:'Step-'+folio(group),folderName:folio(group)+'  '+steps[group][lang*2],
    }
    layers.push({id, name, kind, x:x/1080, y:y/1350, w:w/1080, h:h/1350, ...folder, ...opts})
    return id
  }
  function box(rect:Rect,ink:string,opacity=1){
    layer('Panel','box',rect,{ink,opacity})
  }
  function disc(x:number,y:number,d:number,ink:string){
    layer('Disc','ellipse',[x-d/2,y-d/2,d,d],{ink})
  }
  function vector(elementId:number,rect:Rect,ink:string,angle=0){
    layer('Vector','element',rect,{elementId,ink,angle})
  }
  function type(name:string,words:Words,rect:Rect,size:number,opts:Partial<Layer>={},middle=false){
    const copy = typeof words === 'string' ? {field:words} : {en:words[0],fr:words[1]}
    const id = layer(name,'text',rect,{face:r.body,ink,size,bold:false,leading:1.16,...copy,...opts})
    limits[id] = rect[3]/1350
    if(middle)centered.add(id)
  }
  function node(i:number,x:number,y:number,d:number,tone=color(i)){
    const n = String(i+1)
    vector(marker,[x-d/2,y-d/2,d,d],tone)
    type('Number',[n,n],[x-d*.25,y-d*.26,d*.5,d*.52],d*.42,
      {bold:true,ink:paper,align:'center',leading:1},true)
  }
  function pictogram(i:number,x:number,y:number,d:number){
    const edge=d*(marker===53||marker===48 ? .41 : .5)
    vector(marker,[x-d/2,y-d/2,d,d],color(i))
    vector(pictograms[item.name][i],[x-edge/2,y-edge/2,edge,edge],paper)
  }
  function label(i:number,rect:Rect,size:number,align:Layer['align']='left',tone=ink){
    type('Step',[steps[i][0],steps[i][2]],rect,size,
      {face:r.heading,bold:true,tracking:-.5,leading:1.04,align,ink:tone},true)
  }
  function detail(i:number,rect:Rect,size:number,align:Layer['align']='left',middle=false){
    type('Detail',[steps[i][1],steps[i][3]],rect,size,{align},middle)
  }
  function each(draw:(i:number)=>void){
    for(let i=0;i<steps.length;i++){
      group=i
      draw(i)
    }
    group=-1
  }

  // Exchange the title and the sector emblem as one unit. Dark editions
  // reverse the whole header, keeping text off the decorative geometry.
  function masthead(){
    const reverse=pattern>=4
    const right=pattern%2===1
    const panel=pattern%4>=2
    const face=reverse?paper:ink
    const field=reverse?(panel?accent:ink):panel?tint:paper
    const mark=reverse?paper:contrast(accent,field)>=4.5?accent:ink
    const x=right?167:913
    const left=right?303:60
    const align=right?'right':'left'
    const badge=196+rhythm*6
    if(field!==paper)box([0,0,1080,322],field)
    vector(marker,[x-badge/2,162-badge/2,badge,badge],mark)
    const inset=marker===53||marker===48?42:53
    vector(icon,[x-inset,162-inset,inset*2,inset*2],field)
    type('Brand','label',[left,44,717,36],25,{ink:mark,bold:true,tracking:2.4,align})
    type('Headline','title',[left,89,717,198],90,
      {ink:face,face:r.heading,bold:true,tracking:-1.8,leading:1.01,align},true)
    if(!reverse&&!panel)box([60,319,960,3],ink)
  }

  // The trunk joins the two pairs of numbered leaves. Lines stop under
  // the markers so a node can be moved independently of the connectors.
  function branches(){
    const head=448+rhythm*6
    const foot=906+rhythm*4
    box([534,head,12,foot-head],secondary)
    for(const y of [head,foot])box([270,y-5,540,10],secondary)
    const center=(head+foot)/2
    disc(540,center,176,paper)
    disc(540,center,150,ink)
    vector(117,[494,center-46,92,92],paper)
    each(i=>{
      const x=i%2?807:273
      const y=i>=2?foot:head
      disc(x,y,134,paper)
      node(i,x,y,125)
      label(i,[x-175,y+78,350,82],38,'center')
      detail(i,[x-175,y+174,350,169],29,'center')
    })
  }

  function process(){
    // A check at the end gives a real decision with two labelled exits.
    const x=248+rhythm*8
    for(let i=0;i<3;i++){
      const y=509+i*191
      box([x-6,y,12,18],accent)
      vector(49,[x-19,y+13,38,24],accent,180)
    }
    each(i=>{
      const y=355+i*191
      box([55,y,2*x-110,154],i%2?tint:ink)
      label(i,[78,y+19,2*x-156,116],37,'center',i%2?ink:paper)
      node(i,2*x+16,y+77,93)
      detail(i,[2*x+80,y+6,946-2*x,142],32,'left',true)
    })
    box([x-6,1082,12,36],accent)
    vector(33,[x-205,1100,410,207],accent)
    type('Decision',['All done?','Terminé ?'],[x-104,1176,208,54],33,{align:'center',bold:true},true)
    vector(28,[x+172,1127,200,154],accent)
    type('Complete',['YES   /   Finish','OUI   /   Terminer'],[x+388,1120,619-x,66],30,{bold:true},true)
    type('Review',['NO   /   Review the steps','NON   /   Revoir les étapes'],
      [x+388,1223,619-x,66],30,{bold:true},true)
  }

  function switchback(){
    const gap=154+rhythm*10
    for(const [y,angle] of [[513,0],[967,180]]){
      vector(30,[540-gap/2,y,gap,102],ink,angle)
    }
    vector(30,[733,724,164,151],ink,90)
    each(i=>{
      const x=i===1||i===2?815:265
      const y=i>1?866:365
      const w=540-gap/2-65
      box([x-w/2,y,w,363],tint)
      box([x-w/2,y,w,12],color(i))
      node(i,x,y+65,90)
      label(i,[x-w/2+22,y+117,w-44,84],38,'center')
      detail(i,[x-w/2+22,y+210,w-44,142],28,'center')
    })
  }

  function route(){
    const spread=104+rhythm*14
    const xs=[540-spread,540+spread,540-spread,540+spread]
    for(let i=0;i<3;i++){
      const y=464+i*233
      box([xs[i]-6,y,12,122],secondary)
      box([540-spread,y+110,spread*2,12],secondary)
      box([xs[i+1]-6,y+110,12,123],secondary)
    }
    each(i=>{
      const y=464+i*233
      const back=i%2===1
      const x=back?57:540+spread+6
      const w=477-spread
      const align=back?'right':'left'
      node(i,xs[i],y,171)
      label(i,[back?xs[i]+102:57,y-78,381-spread,156],43,back?'left':'right')
      detail(i,[x,y-98,w,196],29,align,true)
    })
  }

  function staircase(){
    const indent=45+rhythm*9
    each(i=>{
      const x=indent*i
      const y=360+i*236
      box([x,y,1080-x,236],i%2?tint:paper)
      box([x,y,159,236],color(i))
      const n=folio(i)
      type('Number',[n,n],[x+6,y+58,147,120],93,
        {ink:paper,bold:true,face:r.heading,tracking:-3,align:'center'},true)
      label(i,[x+189,y+15,844-x,83],42)
      detail(i,[x+189,y+108,844-x,116],31)
      vector(marker,[x+61,y+179,37,37],paper)
    })
  }

  function timeline(){
    box([534,428,12,734],secondary)
    each(i=>{
      const y=453+i*240
      const right=i%2===1
      const width=397-rhythm*5
      const x=right?1022-width:58
      const align=right?'right':'left'
      const n=folio(i)
      pictogram(i,540,y,144)
      type('Index',[n,n],[x,y-98,width,195],167,
        {face:r.heading,align:right?'left':'right',bold:true,ink:color(i),tracking:-6},true)
      label(i,[right?58:1022-width,y-103,width,84],39,align)
      detail(i,[right?58:1022-width,y-10,width,146],28,align)
    })
  }

  function chain(){
    const d=175+rhythm*8
    box([152,470,776,11],ink)
    each(i=>{
      const x=159+i*254
      const y=617+i*157
      disc(x,475,d,color(i))
      disc(x,475,d-14,paper)
      pictogram(i,x,475,d-26)
      const n=folio(i)
      box([59,y,962,2],ink,.35)
      type('Index',[n,n],[59,y+29,87,99],59,{face:r.heading,bold:true,ink:color(i)},true)
      label(i,[158,y+11,302,135],37)
      detail(i,[492,y+10,529,137],29,'left',true)
    })
    box([59,1245,962,3],ink)
  }

  function fieldNotes(){
    const inset=25+rhythm*4
    each(i=>{
      const x=53+(i%2)*493
      const y=i>1?738:360
      box([x,y,480,365],i===0||i===3?tint:paper)
      node(i,x+inset+38,y+53,82)
      box([x+inset+96,y+52,384-inset*2,3],color(i))
      label(i,[x+inset,y+99,480-2*inset,89],41)
      detail(i,[x+inset,y+197,480-2*inset,157],30)
    })
    box([0,1137,1080,213],ink)
    vector(8,[55,1190,133,91],paper)
    type('Example',example,[210,1158,806,171],40,
      {face:r.heading,ink:paper,leading:1.1},true)
    for(const [j,key] of (['en','fr'] as const).entries()){
      page[key].caption+='\n\n'+example[j]
      page[key].alt=page[key].caption
    }
  }

  masthead()
  const layouts=diagram?[branches,process,switchback,route]:[staircase,timeline,chain,fieldNotes]
  layouts[r.layout]()
  fitArtwork(page,'portrait',limits)
  // Centre within the reserved slot using the taller translation. Switching
  // languages later must never push the other edition into the next row.
  const heights = new Map<string,number>()
  for(const key of ['en','fr'] as const){
    for(const {l,h} of compose(page,'portrait',key).items){
      if(centered.has(l.id))heights.set(l.id,Math.max(heights.get(l.id)??0,h/1350))
    }
  }
  for(const l of layers){
    const h=heights.get(l.id)
    if(h && l.h && l.y!==undefined){
      l.y+=Math.max(0,l.h-h)/2
      l.h=h
    }
  }
  return {...createProject(),format:'portrait',locale,pages:[page],name:item.name+' · '+page[locale].title}
}
