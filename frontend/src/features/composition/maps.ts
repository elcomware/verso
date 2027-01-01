import { stops } from './mapCopy'
import { decisions } from './decisions'
import { contrast, mix, neutral, type Brand } from '../brand/brand'
import type { Copy as ReviewedCopy } from '../../verso-agent/index.ts'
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

export function mapPalette(r:Recipe):Recipe {
  const {item,layout,kind}=r
  const guide=kind==='infographic'
  if(!guide&&layout!==1 || guide&&layout!==1&&layout!==2) return r
  // Keep the type dark on the process and graph paper, independently
  // of the edition's alternating positive and negative print colours.
  const garden=guide&&layout===1&&item.name==='Field report'
  const campus=guide&&layout===2&&item.name==='Campus life'
  const proof= !guide&&item.name==='Business briefing'
  const colors=garden?'f8f2de 103b31 a33d1e 306240 f4b747':campus?'f1effc 1b1b44 4934c9 1b4479 f6df48':
    proof?'e6f2f5 142c44 a23610 1446b4 c9ed73':
    ['fff6df 292836 633eb6 945210 ffb364','f0f6fa 0e253e 225bb1 8b2318 b0e9dd',
      'f8eee8 361436 9d2244 623092 ffbc98','eff5ed 173938 0d6341 a13c12 d6eb73'][r.seed%4]
  const [paper,ink,accent,secondary,tint]=colors.split(' ').map(c=>'#'+c)
  const wash=r.pattern*.008
  return {...r, paper:mix(paper,tint,wash), ink, accent:mix(accent,ink,r.rhythm*.038),
    secondary:mix(secondary,ink,r.ornament*.024),tint:mix(tint,paper,wash)}
}

// Layout coordinates belong to the portrait artboard. The saved result contains
// only editable project layers and folders, with no dependency on the recipe.
// The same print staircase can express reviewed sections without selecting
// a gallery topic, shortening the author's words or implying quantitative
// data. Geometry remains ordinary editable native layers.
export type ReviewedMap={copy:ReviewedCopy;brand:Brand}
export function maps(r:Recipe,reviewed?:ReviewedMap):Project {
  const {item, locale, paper, ink, accent, secondary, tint, rhythm, ornament, pattern} = r
  const guide=reviewed?undefined:guides[item.name]
  const title:Pair=guide?.title??[locale==='en'?reviewed!.copy.title:'',locale==='fr'?reviewed!.copy.title:'']
  const steps=guide?.steps??reviewed!.copy.sections.map(s=>[locale==='en'?s.title:'',locale==='en'?s.body:'',
    locale==='fr'?s.title:'',locale==='fr'?s.body:''] as [string,string,string,string])
  const icon=guide?.icon??0,example:Pair=guide?.example??['','']
  const page = blankPage(reviewed?structuredClone(reviewed.brand):undefined)
  const layers:Layer[] = []
  const limits:Record<string,number> = {}
  const centered = new Set<string>()
  const diagram = r.kind === 'diagram'
  const lang = locale === 'en' ? 0 : 1
  const folio = (i:number) => String(i+1).padStart(2,'0')
  const colors = [accent,secondary,ink]
  const color = (i:number) => colors[(i + (r.seed % 3)) % 3]
  const marker = [50,60,51,53,54,59,57,48][ornament]
  const legible=(foreground:string,background:string)=>contrast(foreground,background)>=4.7?foreground:
    contrast('#000000',background)>contrast('#FFFFFF',background)?'#000000':'#FFFFFF'
  page.layers = layers
  page.fill = paper
  page.light = contrast(paper,'#000000') > contrast(paper,'#ffffff')

  if(reviewed)page[locale].title=reviewed.copy.title
  else for(const [j,key] of (['en','fr'] as const).entries()){
    const heading = title[j].replaceAll('\n',' ')
    const body = steps.map((s,i)=>[folio(i)+'  '+s[j*2],s[j*2+1]].join('\n')).join('\n\n')
    const caption = [heading,body].join('\n\n')
    Object.assign(page[key],{title:heading, label:item.brand.toUpperCase(), body, caption, alt:caption})
  }

  let group = -1
  function layer(name:string,kind:Layer['kind'],[x,y,w,h]:Rect,opts:Partial<Layer>){
    const id = opts.id??'Map-'+(layers.length+1)
    const nameFor=group<0?'':steps[group][lang*2]
    const rawName=Array.from(folio(group)+'  '+nameFor.replace(/\p{Cc}/gu,' ').trim())
    if(reviewed)while(new TextEncoder().encode(rawName.join('')).length>60)rawName.pop()
    const folderName=reviewed?rawName.join(''):folio(group)+'  '+nameFor
    const folder = group < 0 ? {} : {folderId:'Step-'+folio(group),folderName}
    const localName:Record<string,string>={Panel:'Fond',Number:'Numéro',Step:'Rubrique',Detail:'Texte',Headline:'Titre',Brand:'Marque'}
    layers.push({id,name:reviewed&&locale==='fr'?localName[name]??name:name,kind,x:x/1080,y:y/1350,w:w/1080,h:h/1350,...folder,...opts})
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
    const copy=typeof words==='string'?{field:words}:reviewed?{[locale]:words[lang]}:{en:words[0],fr:words[1]}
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
  function label(i:number,rect:Rect,size:number,align:Layer['align']='left',tone=ink){
    type('Step',[steps[i][0],steps[i][2]],rect,size,
      {face:r.heading,bold:true,tracking:-.5,leading:1.04,align,ink:tone,...(reviewed?{id:'step-'+(i+1)}:{})},true)
  }
  function detail(i:number,rect:Rect,size:number,align:Layer['align']='left',middle=false,tone=ink){
    const short=reviewed?undefined:stops[item.name]
    const words:Pair=reviewed?[steps[i][1],steps[i][3]]:[short![0][i],short![1][i]]
    type('Detail',words,rect,size,{align,ink:tone,...(reviewed?{id:'note-'+(i+1)}:{})},middle)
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
    if(reviewed){
      const background=reverse?ink:paper
      const foreground=legible(reverse?paper:ink,background)
      const hasLogo=!!reviewed.brand.logo,hasName=!hasLogo&&reviewed.brand.name!==neutral.name
      if(background!==paper)box([0,0,1080,315],background)
      if(hasName){const name=reviewed.brand.name;type('Brand',[name,name],[60,43,960,47],31,{bold:true,ink:foreground})}
      if(hasLogo){
        // The actual supplied mark remains separately editable; no generated
        // emblem or sample identity is substituted.
        page.logo='full'
        box([813,34,207,87],reviewed.brand.paper)
        layer('Brand','brand',[833,45,167,60],{})
      }
      const right=hasLogo?735:960
      type('Headline','title',[60,hasName?108:65,right,hasName?185:228],91,
        {ink:foreground,face:r.heading,bold:true,tracking:-1.8,leading:1.01},true)
      box([60,312,960,3],foreground,.65)
      return
    }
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
      detail(i,[x-175,y+174,350,169],39,'center')
    })
  }

  function process(){
    const flow=decisions[item.name]
    const pair=(i:number):Pair=>[flow[0][i],flow[1][i]]
    const action=(name:string,copy:Pair,rect:Rect,size:number,tone=ink,bold=true)=>{
      type(name,copy,rect,size,{ink:tone,align:'center',leading:1.06,bold},true)
    }
    for(const [j,key] of (['en','fr'] as const).entries()){
      const [headline,start,question,no,end,detail]=flow[j]
      const body=[start,question,(j?'Non → ':'No → ')+no,(j?'Oui → ':'Yes → ')+end,detail]
        .map(x=>x.replaceAll('\n',' ')).join('\n')
      const caption=headline+'\n\n'+body
      Object.assign(page[key],{title:headline,body,caption,alt:caption})
    }
    type('Brand','label',[56,48,574,39],29,{bold:true,tracking:2.4})
    type('Topic',['DECISION GUIDE','AIDE À LA DÉCISION'],[634,48,390,39],26,{align:'right',tracking:2})
    box([56,113,968,3],ink)
    type('Headline','title',[52,150,973,129],107,{bold:true,leading:1,tracking:-2.2,face:r.heading},true)
    box([55,316,970,160],ink)
    action('Action',pair(1),[91,332,898,126],52,paper)
    vector(227,[55,475,970,670],ink)
    vector(228,[44,570,552,402],ink)
    action('Decision',pair(2),[155,700,330,142],51)
    action('No',['NO','NON'],[612,702,184,53],39,accent)
    action('Yes',['YES','OUI'],[345,1019,150,56],39,secondary)
    box([604,850,420,149],accent)
    action('Alternative',pair(3),[623,861,382,127],46,paper)
    box([55,1132,970,171],tint)
    action('Outcome',pair(4),[82,1147,916,79],57)
    action('Next',pair(5),[82,1228,916,54],39,ink,false)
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
      detail(i,[x-w/2+22,y+210,w-44,142],38,'center')
    })
  }

  function route(){
    const spread=83+rhythm*6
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
      node(i,xs[i],y,140)
      label(i,[back?xs[i]+102:57,y-78,381-spread,156],46,back?'left':'right')
      detail(i,[x,y-98,w,196],39,align,true)
    })
  }

  function staircase(){
    const indent=45+rhythm*9
    if(reviewed){
      // Same native stair structure, but its rhythm is calculated from the
      // actual number of reviewed sections. Ordinals denote display order,
      // never a quantity, score, causal link or invented source fact.
      const n=steps.length,gap=n>6?8:12,start=340,last=1288,row=(last-start-(n-1)*gap)/n
      const step=(70+r.layout*24+rhythm*2)/Math.max(1,n-1)
      const extras=reviewed.brand.extraSwatches
      each(i=>{
        const x=60+(pattern%2?i:n-1-i)*step,y=start+i*(row+gap)
        const w=1020-x,band=Math.min(144,Math.max(72,row*.63))
        const surface=i%2?mix(paper,ink,.075):paper
        const tone=extras?.length?extras[(i+pattern)%extras.length]:color(i)
        const front=legible(ink,surface),numberInk=legible(paper,tone)
        box([x,y,w,row],surface)
        box([x,y,band,row],tone)
        type('Number',[folio(i),folio(i)],[x+6,y+row*.19,band-12,row*.62],Math.min(86,row*.48,(band-12)*.65),
          {ink:numberInk,bold:true,face:r.heading,tracking:-2,align:'center'},true)
        const left=x+band+22,width=w-band-36,titleH=row*.36,bodyH=row*.53
        label(i,[left,y+row*.055,width,titleH],Math.max(36,Math.min(64,row*.28)),'left',front)
        detail(i,[left,y+row*.445,width,bodyH],Math.max(31,Math.min(48,row*.215)),'left',false,front)
      })
      return
    }
    each(i=>{
      const x=indent*i
      const y=360+i*236
      box([x,y,1080-x,236],i%2?tint:paper)
      box([x,y,159,236],color(i))
      const n=folio(i)
      type('Number',[n,n],[x+6,y+58,147,120],93,
        {ink:paper,bold:true,face:r.heading,tracking:-3,align:'center'},true)
      label(i,[x+189,y+15,844-x,90],51)
      detail(i,[x+189,y+108,844-x,116],45)
      vector(marker,[x+61,y+179,37,37],paper)
    })
  }

  function itinerary(grid:boolean){
    const plant=item.name==='Field report'
    const campus=item.name==='Campus life'
    const head=grid?paper:ink
    const highlight=grid?tint:secondary
    if(grid){
      layer('Grid','element',[0,330,1080,1020],{elementId:225,ink:accent,opacity:.29})
      box([0,0,1080,330],ink)
      vector(226,[845,77,190,190],tint)
      vector(224,[62,355,956,896],accent)
    }else{
      if(plant||item.name==='The ritual'){
        disc(951,140,252,tint)
        vector(192,[810,24,245,306],secondary)
      }else{
        disc(928,167,214,secondary)
        vector(icon,[864,103,128,128],paper)
      }
      vector(223,[70,407,226,840],secondary)
      box([60,1282,960,4],ink)
    }
    type('Brand','label',[59,52,747,40],29,{bold:true,tracking:3.3,ink:highlight})
    if(campus && grid){
      page.en.title='Four stops on your campus visit'
      page.fr.title='Visiter le campus en quatre étapes'
    }
    type('Headline','title',[54,106,748,197],92,
      {face:grid?'SpaceGrotesk':r.heading,ink:head,bold:true,leading:1,tracking:-2},true)
    const signs=plant?[117,230,71,229]:campus?[115,116,113,122]:pictograms[item.name]
    const palette=plant&&!grid?['#195d48','#aa421c','#0d5c70','#885222']:[secondary,accent,ink,secondary]
    each(i=>{
      const even=i%2===0
      const x=grid?(even?140:940):(even?124:242)
      const y=grid?458+234*i:434+230*i
      const start=grid?(even?254:60):358
      const w=grid?743:661
      const tone=grid?accent:palette[i]
      disc(x,y,153,tone)
      disc(x,y,144,paper)
      disc(x,y,127,tone)
      vector(signs[i],[x-39,y-39,78,78],plant&&!grid?'#fff8e3':paper)
      const n=folio(i)
      if(grid) box([start,y-59,79,57],tint)
      type('Index',[n,n],[start,y-61,79,61],37,
        {align:'center',bold:true,ink:grid?ink:tone},true)
      label(i,[start+96,y-75,w-96,85],55)
      detail(i,[start+3,y+15,w-3,69],42,'left',true)
      if(i<3&&!grid) box([start,y+116,w,2],ink,.25)
    })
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
      detail(i,[x+inset,y+197,480-2*inset,157],40)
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

  if(reviewed){masthead();staircase()}
  else{
    if(diagram?r.layout!==1:r.layout===0||r.layout===3)masthead()
    const layouts=diagram?[branches,process,switchback,route]:[staircase,()=>itinerary(false),()=>itinerary(true),fieldNotes]
    layouts[r.layout]()
  }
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
  return {...createProject(),contentType:diagram?'diagram':'infographic',format:'portrait',locale,pages:[page],name:reviewed?reviewed.copy.title.slice(0,78):item.name+' · '+page[locale].title}
}
