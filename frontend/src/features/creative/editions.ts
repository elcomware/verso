import { mix, type Brand } from '../brand/brand'
import { legibleTint, over } from '../brand/templatePalette'
import { blankPage, createProject, id, type Format, type Locale, type Page, type Project } from '../projects/model'
import type { Field, Layer } from '../layers/layers'
import { fitArtwork } from '../catalog/artFit'
import { compose } from '../rendering/scene'
import type { Pair, Topic } from './ideaTopics'
import { buildPart, numberLabel, partBounds, parts } from './parts'
import { stories, type Story } from './editionCopy'

export type EditionKey=keyof typeof stories
type Mode=Exclude<EditionKey,'citrus'>
type Align=NonNullable<Layer['align']>
type Face=NonNullable<Layer['face']>
type Tone='paper'|'ink'|'accent'
const index=new Map(parts.map(part=>[part.key,part]))
const both=(s:string):Pair=>[s,s]
const bounded=(v:number,min:number)=>Math.max(min,Math.min(v,1))
function formatOf(key:EditionKey):Format{return key==='atlas'||key==='ledger'?'portrait':'square'}

function arrange(key:EditionKey,story:Story,i:number,variant:number,locale:Locale,idea=false) {
  const {brand:b,label,pages}=story,{title,body}=pages[i]
  const {ink,paper,accent}=b,format=formatOf(key),k=format==='portrait'?.8:1
  const first=i===0,last=i===pages.length-1,step=!first&&!last
  const version=(variant%4+4)%4,flip=version%2===1,alt=version>=2
  const dark=['signal','current','dusk'].includes(key),ground:Tone=dark?'ink':'paper'
  const p=blankPage({...b,logo:''}),layers:Layer[]=[],limits:Record<string,number>={}
  const pad:Record<string,{height:number;weight:number}>={}
  const no=numberLabel(i+1)+'  /  '+numberLabel(pages.length)
  p.fill=b[ground];p.light=!dark;p.layers=layers;p.shade=0
  for(const [j,lang] of (['en','fr'] as const).entries())
    p[lang]={title:title[j],body:body[j],label:label[j],footer:'',caption:title[j]+'\n\n'+body[j],alt:title[j]+'. '+body[j]}
  const role=(name:string)=>'ed-'+name+'-'+layers.length+'-'+p.id.slice(0,10)
  const folders=new Map<string,string>()
  function add(l:Layer,group?:string) {
    if(group) {
      if(!folders.has(group))folders.set(group,id())
      l.folderId=folders.get(group);l.folderName=group
    }
    layers.push(l)
    return l
  }
  function box(name:string,x:number,y:number,w:number,h:number,c:string,r=0,group?:string){
    return add({id:role('fill'),kind:'box',name,x,y,w,h,ink:c,cornerRadius:r},group)
  }
  function circle(x:number,y:number,d:number,c:string,group:string,outline=0){
    const l=box('Disc',x,y,d,d*k,c,50,group)
    if(outline)Object.assign(l,{outlineOnly:true,strokeWidth:outline,strokeInk:c})
    return l
  }

  // Reposition native parts as a whole without flattening their children.
  function part(name:string,x:number,y:number,w:number,h:number,c=accent,n=i,style:Partial<Layer>={}){
    const def=index.get(name)
    if(!def)throw Error('Unknown component '+name)
    const frame=partBounds(def,format)
    const children=buildPart(def,format,locale==='fr',n,c,false,b)
    const folderId=id()
    for(const [j,l] of children.entries()){
      const tone=name==='rail'?['shape','fold','tabbase','tab'][j]:
        l.kind==='text'?'mark':'shape'
      const placed:Layer={...l,id:role(tone),libraryItem:'component.'+name,
        x:bounded(x+(l.x!*1080-frame.x0)*w/frame.w,0),y:bounded(y+(l.y!*frame.height-frame.y0)*h/frame.h,0),
        w:bounded(l.w!*1080*w/frame.w,.01),...style}
      if(l.h)placed.h=bounded(l.h*frame.height*h/frame.h,.001)
      if(l.size)placed.size=Math.max(8,Math.min(400,l.size*h*frame.height/frame.h))
      if(children.length>1)Object.assign(placed,{folderId,folderName:def.title[Number(locale==='fr')]})
      add(placed)
    }
    return layers[layers.length-children.length]
  }
  function type(value:Field|Pair,x:number,y:number,w:number,h:number,size:number,face:Face,align:Align,
                surface:Tone=ground,tint=false,weight=.5,group?:string){
    const fixed=typeof value==='string',heading=value==='title',bodyText=value==='body'
    const ink=tint?legibleTint(accent,b[surface],b):over(b[surface],b)
    const l=add({kind:'text',id:role((tint?'tint':'on')+surface),
      ...(fixed?{field:value}:{en:value[0],fr:value[1],name:value[Number(locale==='fr')].slice(0,50)}),
      x,y,w,size,face,align,bold:!bodyText&&face!=='Mono'&&face!=='Fraunces',ink,
      tracking:heading?-size*.035:value==='label'?2:0,leading:bodyText?1.28:heading?.99:1},group)
    limits[l.id]=h;pad[l.id]={height:h,weight}
    return l
  }
  const align:Align=flip?'right':'left'
  const titleFace=(regular:Face):Face=>alt&&!flip?(regular==='Fraunces'?'Manrope':'Fraunces'):regular
  function text(x:number,y:number,w:number,h:number,space:number,bodyHeight:number,size:number,
                face:Face,side:Align,base:Tone=ground,tint=false,small=38){
    type('title',x,y,w,h,size,titleFace(face),side,base,tint,1)
    type('body',x,y+h+space,w,bodyHeight,small,'DM',side,base,false,0)
  }
  function chip(x:number,y:number,w:number,h:number,tone:Tone,r=50){
    box('Label',x,y,w,h,b[tone],r,'Signature')
    type('label',x+.01,y,w-.02,h,27,'SpaceGrotesk','center',tone,false,.5,'Signature')
  }
  function page(x:number,y:number,w:number,surface:Tone=ground,side:Align='right'){
    type(both(no),x,y,w,.046,26,'Mono',side,surface)
  }
  function nav(x:number,y:number,d:number,left:boolean,tone:Tone,group:string){
    circle(x,y,d,b[tone],group)
    const l=type(both(left?'‹':'›'),x,y-d*k*.06,d,d*k,d*915,'DM','center',tone,false,.5,group)
    l.tracking=0
  }

  // The last two options combine parts from different families. Preserve
  // every field and the access key of every part used by the new arrangement.
  if(alt){
    const mark=step?numberLabel(i):first?'01':'05'
    if(key==='signal'){
      part('pinstripe',0,0,1,1,paper).opacity=.042
      type('label',.087,.084,.60,.06,26,'Mono','left')
      page(.714,.09,.204)
      if(flip){
        part('port',0,.224,.58,.34,accent,1,{mirrorX:true})
        part('spark',.285,.279,.229,.229,over(accent,b)).id=role('mark')
        part('echo',.652,.262,.255,.255,paper).opacity=.6
        text(.083,.591,.834,.182,.032,.147,90,'SpaceGrotesk','left')
      }else{
        part('ticket',.089,.219,.822,.663,accent)
        type(both(mark),.335,.276,.33,.081,57,'Mono','center','accent')
        text(.155,.37,.69,.20,.036,.19,95,'SpaceGrotesk','center','accent')
      }
    }else if(key==='lilac'){
      if(!flip){
        part('arc',0,0,1,.485,ink,1,{mirrorY:true})
        layers.at(-1)!.y=0
        chip(.287,.048,.426,.061,'accent')
        part('spark',.424,.262,.152,.152,ink)
        text(.123,.438,.754,.212,.042,.17,103,'Manrope','center')
      }else{
        part('port',.32,.169,.68,.33,accent)
        part('echo',.349,.207,.254,.254,over(accent,b)).id=role('mark')
        type('label',.071,.053,.817,.06,30,'SpaceGrotesk','left')
        text(.071,.515,.855,.186,.034,.156,89,'Manrope','left')
      }
      page(.36,.903,.28,'paper','center')
    }else if(key==='ledger'){
      box('Graph paper',0,0,1,1,ink).decoration='grid';layers[0].opacity=.43
      type('label',.074,.06,.646,.06,28,'Mono','left')
      part('pennant',.762,0,.156,.145,accent,i+1)
      const high=flip?.215:.593
      part('port',flip?0:.155,high,.845,.266,accent,1,{mirrorX:flip})
      for(let j=0;j<3;j++)part('rosette',(flip?.107:.25)+j*.219,high+.066,.167,.1336,over(accent,b),1,{opacity:.45+j*.25}).id=role('mark')
      text(.076,flip?.506:.168,.843,.196,.035,.152,103,'SpaceGrotesk',align)
      part('rail',0,.935,1,.065,accent,i+1)
    }else if(key==='current'){
      part('current',0,flip?0:.709,1,.291,accent,i,{mirrorY:flip,mirrorX:i%2===1})
      const t=flip?.287:.067
      type('label',.069,t,.59,.058,27,'Mono','left')
      page(.704,t+.007,.225)
      if(flip){
        part('echo',.075,.45,.307,.307,accent)
        part('spark',.18,.552,.098,.098,paper)
        text(.437,.415,.491,.234,.04,.224,85,'Narrow','left')
      }else{
        part('spark',.455,.181,.09,.09,accent)
        text(.112,.298,.776,.193,.039,.153,99,'SpaceGrotesk','center','ink',true)
      }
    }else if(key==='atlas'){
      type('label',.076,.064,.626,.053,26,'Mono','left')
      page(.711,.066,.213)
      const top=flip?.178:.542
      part('ticket',.076,top,.848,.324,ink)
      const cx=flip?.653:.141
      part('echo',cx,top+.077,.218,.1744,accent)
      part('spark',cx+.078,top+.139,.062,.0496,paper)
      type(both(mark),flip?.143:.46,top+.066,.393,.193,146,'Fraunces',align,'ink')
      text(.076,flip?.539:.141,.848,.177,.038,.159,107,'Fraunces',align)
      part('rail',0,.94,1,.06,accent,i+1)
    }else{
      chip(.291,.068,.418,.06,'accent')
      part('pinstripe',0,.16,1,.376,paper).opacity=.04
      if(!flip){
        part('echo',.345,.19,.31,.31,accent)
        circle(.471,.316,.058,paper,'Label')
      }else{
        for(let j=0;j<3;j++){
          const d=j===1?.302:.194
          part('spark',.5+.273*(j-1)-d/2,.347-d/2,d,d,j===1?accent:paper)
        }
      }
      text(.092,.552,.816,.177,.036,.123,93,'Fraunces','center')
      page(.363,.919,.274,'ink','center')
    }
  }else if(key==='signal'){
    part('pinstripe',0,0,1,1,paper).opacity=.036
    chip(flip?.62:.08,.074,.30,.055,'accent',3)
    for(let j=0;j<3;j++)circle((flip?.08:.802)+j*.047,.09,.024,accent,'Chapters',step&&i!==j+1?2:0)
    if(step){
      box('Rule',.08,.222,.84,.003,accent)
      part('pennant',flip?.08:.77,.222,.15,.18)
      text(flip?.304:.08,.286,.616,.231,.053,.26,102,'SpaceGrotesk',align,'ink',true,36)
      layers.at(-1)!.x=flip?.126:.08;layers.at(-1)!.w=.794
    }else if(first){
      const head=type('title',.077,.194,.846,.379,166,titleFace('SpaceGrotesk'),align,'ink',false,1)
      if(!idea)head.runs={en:[{from:10,to:15,ink:accent}],fr:[{from:3,to:8,ink:accent}]}
      type('body',flip?.202:.082,.634,.716,.173,41,'DM',align,'ink',false,0)
    }else{
      for(let j=0;j<3;j++)circle(.353+j*.079,.23,.136,accent,'Chapters',j===2?0:4)
      text(.096,.418,.808,.175,.037,.148,118,'SpaceGrotesk','center','ink',true)
    }
    box('Footer',0,.902,1,.098,accent)
    page(.08,.928,.36,'accent','left')
    for(let j=0;j<3;j++){
      const x=.739+j*.065
      box('Key',x,.926,.05,.05,ink,3,'Wayfinding')
      type(both(last?'‹':'›'),x,.921,.05,.05,47,'DM','center','ink',false,.5,'Wayfinding')
    }
  }else if(key==='lilac'){
    part('arc',0,.655,1,.345,ink)
    layers.at(-2)!.ink=accent;layers.at(-2)!.opacity=.60
    chip(.30,.071,.40,.052,'ink')
    part('spark',.09,.105,.061,.061,ink).opacity=.58
    part('spark',flip?.832:.685,.727,.048,.048,ink).opacity=.44
    if(step){
      const x=flip?.08:.727
      circle(x,.187,.193,accent,'Number')
      type(both(numberLabel(i)),x,.187,.193,.193,87,'SpaceGrotesk','center','accent',false,.5,'Number')
      text(flip?.293:.094,.228,.613,.213,.04,.215,94,'Manrope',align,'paper',false,36)
      layers.at(-1)!.x=.094;layers.at(-1)!.w=.812
    }else if(first){
      part('spark',.79,.157,.091,.091,ink)
      text(.093,.247,.814,.275,.047,.148,127,'Manrope',align,'paper',false,39)
    }else{
      circle(.413,.188,.174,accent,'Bookplate')
      part('spark',.445,.22,.11,.11,over(accent,b)).id=role('mark')
      text(.094,.39,.812,.207,.029,.097,102,'Manrope','center')
    }
    if(!first)nav(.078,.894,.072,true,'paper','Previous')
    if(!last)nav(.85,.894,.072,false,'paper','Next')
    page(.33,.931,.34,'ink','center')
  }else if(key==='ledger'){
    box('Graph paper',0,0,1,1,ink).decoration='grid'
    layers[0].opacity=.49
    chip(.339,.056,.322,.048,'accent',4)
    part('rail',0,.925,1,.075,accent,i+1)
    part('rosette',flip?.805:.064,.14,.065,.052)
    part('rosette',flip?.048:.865,.822,.081,.0648)
    if(i===2){
      part('ticket',.115,.195,.77,.61)
      type(both('02'),.34,.26,.32,.064,48,'Mono','center','accent')
      text(.2,.339,.6,.136,.042,.19,76,'SpaceGrotesk','center','accent',false,36)
    }else if(i===3){
      text(.14,.231,.719,.204,.044,.25,94,'SpaceGrotesk',align,'paper',false,42)
      if(!idea)for(let j=0;j<3;j++)circle(.086,.493+j*42*1.28/1350,.025,accent,'Checklist')
    }else{
      if(!first){
        const r=part('rosette',.409,.195,.182,.1456)
        if(last)circle(.468,.242,.064,over(accent,b),'Seed').id=role('mark')
        else type(both('1'),r.x!,.195,.182,.1456,88,'SpaceGrotesk','center','accent')
      }
      text(.082,first?.239:.358,.836,first?.244:.202,.051,.179,first?132:102,'Manrope',flip?'left':'center','paper',false,39)
    }
  }else if(key==='citrus'){
    const side=i===1,d=last?.418:.398
    const img=['english-listening','english-conversation','english-progress'][i]
    const x=side?.081:last?.511:.521,y=last?.188:.279
    if(last){
      // Vertical housing has a semicircle at the lower end.
      box('Panel',.463,0,.514,.423,accent,0,'Portrait')
      circle(.463,.166,.514,accent,'Portrait')
    }else part('port',side?0:.505,.251,.495,.454,accent,1,{mirrorX:side})
    circle(x-.012,y-.012,d+.024,paper,'Portrait')
    add({kind:'image',id:role('portrait'),name:'Portrait',photo:img,libraryItem:'photo.'+img,
      x,y,w:d,h:d,mask:'ellipse',photoFit:'fill',cropX:.5,cropY:.5,zoom:1},'Portrait')
    type('label',.067,.067,.38,.056,26,'SpaceGrotesk','left')
    const start=side?.551:.067
    if(!last)for(let j=0;j<9;j++)
      box('Hatch',side?.223+j*.017:.648+j*.017,.745,.01,.044,accent,0,'Hatching').angle=27
    for(let j=0;j<8;j++)circle(start+(j%4)*.035,(side?.159:.227)+Math.floor(j/4)*.035,.011,ink,'Dots').opacity=.42
    text(start,last?.395:side?.231:.398,side?.394:.426,side?.195:.232,.039,last?.147:side?.301:.147,
      side?81:86,'SpaceGrotesk','left','paper',false,side?33:35)
    box('Rule',.067,.877,.865,.003,ink).opacity=.35
    page(.687,.909,.245)
    type(both('LOMÉ   /   TG'),.067,.909,.4,.046,25,'Mono','left')
  }else if(key==='current'){
    const edge=mix(ink,accent,.48),centre=mix(ink,accent,.86)
    const band=(x:number,y:number,w:number,h:number,top:boolean,mirror:boolean)=>{
      const wave=part('current',x,y,w,h,edge,1,{mirrorX:mirror,mirrorY:top,elementPaper:centre})
      wave.id=role('flow')
    }
    band(0,0,1,.174,true,(i%2===0)!==flip)
    band(0,.81,1,.19,false,(i%2===0)===flip)
    const x=flip?.812:.081
    const bars=[.28,.51,.78,.44,1,.71,.53,.27]
    bars.forEach((f,j)=>box('Pulse',x+j*.013,.236-.032*f,.01,.064*f,accent,50,'Radio'))
    type('label',flip?.324:.209,.204,.467,.064,27,'SpaceGrotesk',align)
    page(flip?.08:.72,.214,.2,'ink',flip?'left':'right')
    if(first){
      part('echo',flip?.055:.644,.336,.3,.3,accent).opacity=.45
      text(flip?.391:.074,.293,.535,.349,.037,.108,126,'Narrow',align,'ink',false,35)
      const h=layers.at(-2)!
      if(!idea)h.runs={en:[{from:10,to:17,ink:accent}],fr:[{from:8,to:13,ink:accent}]}
      layers.at(-1)!.x=.08;layers.at(-1)!.w=.84
    }else{
      part('echo',flip?.081:.766,.301,.15,.15,accent).opacity=.62
      if(!last)type(both(numberLabel(i)),flip?.74:.08,.306,.18,.082,59,'Mono',align,'ink',true)
      text(.08,.399,.84,.143,.036,.194,80,'SpaceGrotesk',align,'ink',true,36)
    }
  }else if(key==='atlas'){
    type('label',.071,.057,.67,.053,27,'Mono','left')
    if(step)part('pennant',.786,0,.142,.14,accent,i)
    else part('spark',.825,.047,.086,.086*k,ink)
    box('Rule',.07,.127,step?.716:.856,.002,ink)
    const right=(i%2===0)!==flip
    const u=right?.355:0,centre=right?.585:.415
    part('port',u,.207,.645,.318,ink,1,{mirrorX:!right})
    const f=step?.14+i*.053:.291
    circle(centre-f/2,.366-f*k/2,f,accent,'Lens')
    circle(centre-.052,.366-.052*k,.104,ink,'Lens')
    circle(centre-.022,.366-.022*k,.044,paper,'Lens')
    for(let j=0;j<4;j++)box('Register',(right?.075:.773)+j*.039,.291,.012,.154,ink,0,'Register').opacity=1-j*.21
    text(.069,.562,.862,.15,.024,.134,106,'Fraunces',align)
    part('rail',0,.932,1,.068,accent,i+1)
  }else{
    part('pinstripe',0,0,1,1,paper).opacity=.042
    type('label',.069,.062,.604,.055,28,'Mono','left','ink',true)
    page(.718,.067,.214)
    const right=(i%2===0)!==flip
    const x=right?.527:.067
    circle(x,.187,.406,accent,'Record')
    part('echo',x+.014,.201,.378,.378,ink).opacity=.67
    circle(x+.126,.313,.154,ink,'Label')
    circle(x+.183,.37,.04,paper,'Label')
    part('spark',right?.856:.066,.164,.083,.083,paper)
    const start=right?.066:.517
    type('title',start,.202,.413,.345,first?113:91,titleFace('Fraunces'),right?'left':'right','ink',false,.53)
    part('ticket',.067,.683,.866,.247,accent)
    type('body',.126,.719,.748,.175,40,'DM',flip?'right':'left','accent')
    if(!idea&&step)type(both((17+i)+':00'),start,.559,.413,.065,36,'Mono',right?'left':'right','ink',true)
  }

  fitArtwork(p,format,limits)
  // Leave room for the taller translation when tucking copy under a heading.
  const used=new Map<string,number>()
  for(const lang of ['en','fr'] as const){
    const scene=compose(p,format,lang)
    for(const it of scene.items)used.set(it.l.id,Math.max(used.get(it.l.id)??0,it.h/scene.h))
  }
  for(const l of layers){
    const spec=pad[l.id]
    if(spec)l.y=l.y!+Math.max(0,spec.height-(used.get(l.id)??0))*spec.weight
  }
  return p
}
export function editionPages(key:EditionKey,locale:Locale='en'):Page[]{
  const story=stories[key]
  return story.pages.map((_,i)=>arrange(key,story,i,0,locale))
}
export function editionIdea(key:Mode,topic:Topic,brand:Brand,locale:Locale,variant:number):Project{
  const end:Pick<Topic['steps'][number],'label'|'note'>=topic.closing??{label:['Your next step','À vous de jouer'],note:['Which step will you try first?','Par quelle étape allez-vous commencer ?']}
  const story:Story={label:topic.label,brand,pages:[{title:topic.title,body:topic.intro},
    ...[...topic.steps,end].map(s=>({title:s.label,body:s.note}))]}
  const pages=story.pages.map((_,i)=>arrange(key,story,i,variant,locale,true))
  return {...createProject(),locale,format:formatOf(key),pages,contentType:'carousel',name:pages[0][locale].title}
}
