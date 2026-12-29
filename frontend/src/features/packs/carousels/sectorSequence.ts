import { blankPage, createProject, type Locale, type Page, type Project } from '../../projects/model'
import type { Field, Layer } from '../../layers/layers'
import type { Collection } from '../../catalog/guidedProjects'
import { fitArtwork } from '../../catalog/artFit'
import { sections, alternateAlt } from '../sections'
import { guides } from './guides'
import { motifs } from '../motifs/library'
import { mix } from '../../brand/brand'
import { compose } from '../../rendering/scene'

type Slot = [x:number, y:number, width:number, height:number]
type Words = Field | [en:string, fr:string]
const folio = (n:number) => n.toString().padStart(2, '0')

// Compose at the same reference width as the editor. Each placement becomes
// a native layer. Only the opener and the second step need a photo decode.
function frame([x,y,w,h]: Slot) {
  return { x:x/1080, y:y/1350, w:w/1080, h:h/1350 }
}

// Recompose the collection artwork as a small spot illustration. Some source
// shapes bleed past the edge of the original. Fit all of them inside the plate.
function vignette(name:string,locale:Locale):Layer[]{
  const motif=motifs.find(m=>m.name===name)
  if(!motif)return []
  const right=Math.max(...motif.shapes.map(([,x,,w])=>x+w))
  const bottom=Math.max(...motif.shapes.map(([,,y,,h])=>y+h))
  const scale=Math.min(.43,.217/(bottom-.5))
  return motif.shapes.map(([kind,x,y,w,h,angle,tone,opacity],index)=>({
    id:'Plate-'+index,kind,angle,opacity,
    folderId:'Artwork',folderName:motif.labels[locale==='fr'?1:0],
    name:(kind==='box'?'Rectangle ':'Ellipse ')+folio(index+1),
    x:.924-scale*(right-x),y:.357-scale*(bottom-y),
    w:Math.max(.01,w*scale),h:Math.max(.001,h*scale),
    ink:mix(motif.deep,motif.gold,tone),
  }))
}

// Close the whitespace when both translations fit a short heading. Leave
// enough room for either language if the saved project is switched later.
function balanceHeading(page:Page) {
  const title = page.layers?.find(l=>l.field==='title')
  const body = page.layers?.find(l=>l.field==='body')
  if (!title?.h || title.y===undefined || body?.y===undefined) return
  const heights = (['en','fr'] as const).map(lang=>{
    const scene = compose(page,'portrait',lang)
    const heading = scene.items.find(item=>item.l.field==='title')
    return heading ? heading.h/scene.h : 1
  })
  const slack = Math.max(0, title.h - Math.max(...heights))
  title.y += slack*.35
  title.h -= slack
  body.y -= slack*.65
}

export function sectorSequence(pack:Collection, locale:Locale, first:string, second:string):Project {
  const { cover, title, steps, example, icon } = guides[pack.name]
  const { colours:[deep,paper,accent,gold], alt, image } = sections[pack.name]
  const modern = cover==='index' || cover==='folio'
  const face = cover==='index' ? 'SpaceGrotesk' : cover==='folio' ? 'DM' : cover==='poster' ? 'Fraunces' : 'PlayfairDisplay'
  const pages = Array.from({length:steps.length+1}, (_,i) => {
    const page = blankPage()
    const layers:Layer[] = []
    const limits:Record<string,number> = {}
    const no = folio(i)
    const dark = i===0 ? cover==='journal'||cover==='index' : i===2 || i===4
    const ink = dark ? paper : deep
    const mark = dark ? gold : accent
    page.layers=layers
    page.light=!dark
    page.fill=dark ? deep : paper

    for(const [j,lang] of (['en','fr'] as const).entries()){
      const heading = i===0 ? title[j] : steps[i-1][2*j]
      const body = i===0 ? '' : steps[i-1][2*j+1]
      const photoAlt = i===0 ? alternateAlt[image][j] : i===2 ? alt[j] : ''
      const caption = i===0
        ? [heading.replaceAll('\n',' '),steps.map((s,k)=>(k+1)+'. '+s[2*j]).join('\n')].join('\n\n')
        : [heading,body,i===3 ? example[j] : ''].filter(Boolean).join('\n\n')
      Object.assign(page[lang],{title:heading,body,caption,label:pack.brand.toUpperCase(),
        alt:[photoAlt,caption].filter(Boolean).join('\n')})
    }

    function box(id:string,slot:Slot,colour:string,opacity=1,kind:'box'|'ellipse'='box'){
      layers.push({id,name:id,kind,...frame(slot),ink:colour,opacity})
    }
    function symbol(id:string,elementId:number,slot:Slot,colour:string){
      layers.push({id,name:id,elementId,kind:'element',...frame(slot),ink:colour})
    }
    function photograph(slot:Slot){
      layers.push({id:'photograph',name:'Photograph',kind:'image',...frame(slot),photo:i===0?second:first})
    }
    function text(id:string,value:Words,slot:Slot,size:number,options:Partial<Layer>={}){
      const words=typeof value==='string'?{field:value}:{en:value[0],fr:value[1]}
      layers.push({id,kind:'text',name:id,...frame(slot),...words,ink,face:'DM',size,leading:1.05,...options})
      limits[id]=slot[3]/1350
    }
    function heading(slot:Slot,size:number,align:Layer['align']='left'){
      text('Heading','title',slot,size,{face,align,bold:cover!=='journal',leading:1.02,tracking:-size*(modern ? .032 : .026)})
    }
    function detail(slot:Slot,size=53,align:Layer['align']='left'){
      text('Explanation','body',slot,size,{align,bold:false,leading:1.23,tracking:-.8})
    }
    function masthead(){
      text('Imprint','label',[72,60,580,46],32,{bold:true,tracking:2})
      text('Section',i===0 ? ['FOUR STEPS','QUATRE ÉTAPES'] : i===1||i===4 ? ['FIELD GUIDE','GUIDE PRATIQUE'] : ['STEP  '+no,'ÉTAPE  '+no],
        [692,59,316,47],29,{face:'Mono',ink:mark,bold:false,align:'right'})
      box('Hairline',[72,127,936,2],ink,.65)
    }
    function progress(colour=mark){
      for(let k=0;k<steps.length;k++){
        box('Progress-'+k,[72+k*238,1265,222,9],colour,k<i?1:.2)
      }
    }
    function number(slot:Slot,size:number){
      text('Number',[no,no],slot,size,{face:modern?'SpaceGrotesk':'Fraunces',ink:mark,bold:modern,tracking:-size*.032})
    }
    if(i===0){
      if(cover==='journal'){
        photograph([0,0,1080,1350])
        box('Veil',[0,0,1080,1350],deep,.26)
        box('wash',[0,0,1080,1350],deep)
        box('Masthead',[0,0,1080,145],deep)
        masthead()
        heading([70,821,942,328],157)
        text('Invitation',['READ THE GUIDE','DÉCOUVRIR LE GUIDE'],[74,1211,640,48],30,{ink:gold,tracking:2})
        symbol('Arrow',30,[759,1172,253,117],gold)
      }else if(cover==='index'){
        masthead()
        heading([64,177,954,434],143)
        photograph([0,666,1080,684])
        box('Tab',[799,562,209,208],gold)
        symbol('Arrow',128,[825,588,157,157],deep)
      }else if(cover==='poster'){
        masthead()
        heading([58,184,964,292],141,'center')
        photograph([74,537,932,656])
        symbol('Ornament',icon===72?150:icon===87?138:144,[241,1212,598,108],accent)
      }else{
        masthead()
        photograph([72,177,936,663])
        box('Locator',[72,840,134,132],deep)
        symbol('Emblem',icon,[100,866,78,78],gold)
        text('Issue',['PRACTICAL GUIDE','GUIDE PRATIQUE'],[241,894,756,44],29,{ink:accent,tracking:2})
        heading([65,990,954,296],144)
      }
    }else if(i===1){
      masthead()
      number([59,156,521,355],338)
      box('Medallion',[697,194,312,312],gold,1,modern?'box':'ellipse')
      symbol('Emblem',icon,[769,266,168,168],deep)
      box('Divider',[72,577,936,3],mark)
      heading([67,635,948,238],113)
      detail([73,914,918,285])
      progress()
    }else if(i===2){
      if(cover==='journal'||cover==='poster'){
        photograph([0,0,1080,612])
        box('Number-card',[70,524,181,155],deep)
        number([90,528,144,130],119)
        text('Imprint','label',[284,637,724,42],30,{tracking:2,ink:gold})
      }else{
        masthead()
        photograph([72,166,936,483])
      }
      heading([66,710,950,221],107)
      detail([73,962,935,264],50)
      progress()
    }else if(i===3){
      masthead()
      heading([66,203,948,259],124)
      detail([73,487,922,282])
      const panel=modern ? deep : accent
      box('Example',[0,820,1080,530],panel)
      text('Legend',['IN PRACTICE','EN PRATIQUE'],[72,888,314,40],29,{ink:paper,tracking:2.2})
      box('Rule',[393,904,615,2],paper,.6)
      text('Example-text',example,[72,973,936,234],60,{ink:paper,face:modern?'DM':'Fraunces',bold:false,leading:1.12,tracking:-1})
      progress(paper)
    }else{
      masthead()
      layers.push(...vignette(pack.name,locale))
      number([59,152,442,328],301)
      heading([65,530,951,263],128)
      detail([73,835,920,275])
      text('Invitation',['SAVE THIS GUIDE','GARDEZ CE GUIDE'],[73,1156,822,53],33,{ink:gold,tracking:1.8})
      symbol('Bookmark',121,[944,1134,71,71],gold)
      progress()
    }
    fitArtwork(page,'portrait',limits)
    if(i>0)balanceHeading(page)
    return page
  })
  return {...createProject(),format:'portrait',name:pack.name+' · '+pages[0][locale].title.replaceAll('\n',' '),locale,pages}
}
