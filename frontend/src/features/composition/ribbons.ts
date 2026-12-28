import type { Recipe } from './recipe'
import { slideCopy } from './carouselCopy'
import { blankPage, createProject, type Project } from '../projects/model'
import { contrast, mix } from '../brand/brand'
import { compose } from '../rendering/scene'
import { fitArtwork } from '../catalog/artFit'
import type { Field, Layer } from '../layers/layers'

type Slot = [x:number, y:number, w:number, h:number]
type Pair = [en:string, fr:string]
const folio = (number:number) => String(number).padStart(2,'0')
const frame = ([x,y,w,h]:Slot) => ({x:x/1080,y:y/1350,w:w/1080,h:h/1350})
const inks = {
  bold:['b5ef65 0f2431 ff7150 f9fce9','f8afcc 291935 e6fa66 fff6f0','83ddfb 111d4a ff8254 f3f7ff','ffca35 131e2d ff673b fff9e9'],
  vintage:['ebb977 222729 f08854 fff4d6','ecb9a1 36222a c6d469 f9ecd0','b7ce98 142f2f f5a941 fff4de','f4c57e 2d1e35 f18a80 fff1db'],
  editorial:['c8dca8 172f25 f99662 fdf7e8','bdd6f8 1b2545 f99461 f8f5ec','f2b99d 311939 f6c258 fcf5ee','eed582 252729 b2d2dc fff6e2'],
  modern:['a4d4ff 0a1b3b faae72 f3f8ff','bfb8fd 19143c f0fe87 f6f3ff','ffb39e 35111f ffdc6d fff3ec','9cf7bb 0b302b ffbc76 eafff3'],
}

// Each layout uses a full set of four print colours. Keeping the choices
// deterministic lets the gallery show the exact swatches used by the editor.
export function ribbonPalette(r:Recipe):Recipe {
  const [bright,dark,pop,light]=inks[r.style][((r.seed>>>9)^(r.seed>>>20))%4].split(' ').map(c=>'#'+c)
  const [paper,ink,accent,secondary]=[
    [bright,dark,pop,light],
    [dark,light,bright,mix(light,bright,.33)],
    [light,dark,bright,pop],
    [light,dark,pop,bright],
  ][r.layout]
  return {...r,paper,ink,accent,secondary,tint:mix(paper,ink,.08)}
}

export function ribbons(r:Recipe):Project {
  const {item,locale,paper,ink,accent,secondary,layout,pattern,rhythm,ornament}=r
  const index=locale==='fr'?1:0
  const uppercase=layout===0 && r.style==='bold'
  const pages=Array.from({length:5},(_,i)=>{
    const cover=i===0
    const page=blankPage()
    const layers:Layer[]=[]
    const limits:Record<string,number>={}
    const no=folio(i)
    const reversed=layout===0 && i===1 || layout===2 && i%2===0 || layout===3 && i===4
    const fg=reversed && layout===0 ? secondary : reversed ? paper : ink
    const bg=reversed?ink:layout===0 && (i===2||i===3) ? secondary : paper
    page.fill=bg
    page.layers=layers
    page.light=contrast(bg,'#000000')>contrast(bg,'#ffffff')
    const editions=[slideCopy(item.name,i,0),slideCopy(item.name,i,1)]
    const scene=editions[0].scene
    for(const [j,lang] of (['en','fr'] as const).entries()) {
      const {title,body,caption,alt}=editions[j]
      Object.assign(page[lang], {title:uppercase ? title.toUpperCase() : title,body,caption,alt,label:item.brand.toUpperCase()})
    }

    function layer(kind:Layer['kind'],name:string,slot:Slot,colour:string,props:Partial<Layer>={}){
      const id='part-'+folio(layers.length+1)
      layers.push({id,kind,name,ink:colour,...frame(slot),...props})
      return id
    }
    function text(name:string,words:Field|Pair,slot:Slot,size:number,colour:string,props:Partial<Layer>={}){
      const copy=typeof words==='string' ? {field:words} : {en:words[0],fr:words[1]}
      const id=layer('text',name,slot,colour,{face:r.body,bold:false,leading:1.07,size,...copy,...props})
      limits[id]=slot[3]/1350
    }
    function headline(slot:Slot,size:number,align:Layer['align']='left'){
      text('Headline','title',slot,size,fg,{face:uppercase?'Narrow':r.heading,bold:true,leading:uppercase?.93:1.01,
        tracking:-size*(uppercase?.011:r.style==='modern'?.043:.022),align})
    }
    function copy(slot:Slot,size:number,colour=fg,align:Layer['align']='left'){
      text('Guide','body',slot,size,colour,{leading:1.21,bold:uppercase,tracking:-.8,align})
    }
    function vector(id:number,slot:Slot,colour:string,name:string,props:Partial<Layer>={}){
      layer('element',name,slot,colour,{elementId:id,...props})
    }
    function disc(x:number,y:number,d:number,colour:string) {
      layer('ellipse','Disc',[x-d/2,y-d/2,d,d],colour)
    }
    function group(id:string,name:Pair,draw:()=>void){
      const start=layers.length
      draw()
      for(const l of layers.slice(start)){
        l.folderId=id
        l.folderName=name[index]
      }
    }
    function masthead(colour=fg,rule=true){
      text('Imprint','label',[76,59,640,53],38,colour,{bold:true,tracking:2.4})
      const count=folio(i+1)+' / 05'
      text('Folio',[count,count],[741,58,264,54],36,colour,{face:'Mono',align:'right'})
      if(rule)layer('box','Rule',[76,132,928,4],colour,{opacity:.74})
    }
    function mark(x:number,y:number,d:number,fill:string,letter:string,border?:string){
      group('Mark',['Step number','Numéro d’étape'],()=>{
        if(border){
          disc(x,y,d+52,border)
          disc(x,y,d+40,bg)
        }
        disc(x,y,d,fill)
        text('Step',[no,no],[x-d/2,y-d*.238,d,d*.52],d*.437,letter,{align:'center',face:'Inter',bold:true,tracking:-3})
      })
    }
    function invitation(y:number,colour:string){
      const label:Pair=cover ? ['START HERE','COMMENCER'] : i===4 ? ['SAVE THIS GUIDE','GARDEZ CE GUIDE'] : ['NEXT STEP','ÉTAPE SUIVANTE']
      text('Invitation',label,[76,y-21,644,55],38,colour,{tracking:2.1,bold:true})
      if(i===4)vector(121,[934,y-37,74,74],colour,'Save')
      else vector(30,[723,y-63,287,126],colour,'Arrow')
    }
    if(layout===0){
      // The opening scene establishes the subject. The next four numbers
      // travel along the skyline, over the dark, light and closing spreads.
      masthead()
      if(cover){
        headline([68,188,951,592],uppercase?206:182)
        group('Scene',['Panorama','Panorama'],()=>{
          const x=scene===211?235:748+ornament*13
          disc(x,1012,333+rhythm*14,accent)
          vector(scene,[0,818,1080,532],ink,'Panorama')
        })
      } else {
        headline([69,189,946,352],uppercase?186:141)
        copy([77,581,909,265],68,reversed?secondary:fg)
        const height=[0,387,334,407,303][i]+rhythm*8
        const facade=scene===206?207:scene
        vector(facade,[0,1350-height,1080,height],reversed?paper:fg,'Horizon')
        mark(540,1045,212+rhythm*5,accent,ink)
      }
    }else if(layout===1){
      // Alternate bends by rotating a single shape. The outer endpoints
      // meet at y=765. Only the depth changes between editions.
      const mid=765
      const amp=368+rhythm*8
      const low=i%2===1
      vector(205,[0,0,1080,1350],accent,'Dot grid',{opacity:.11+pattern*.01})
      if(cover){
        vector(203,[0,mid-226*amp/400,1080,520*amp/400],accent,'Approach')
        headline([73,150,945,267],130)
        copy([78,453,740,193],59,secondary)
        invitation(1216,accent)
      }else{
        const y=low?mid+amp:mid-amp
        vector(204,[0,Math.min(mid,y)-60*amp/400,1080,520*amp/400],accent,'Bend',{angle:low?0:180})
        mark(540,y,189+rhythm*3,accent,bg,accent)
        const top=low?187:713
        headline([108,top,864,281],138)
        copy([112,top+312,855,246],66,secondary)
      }
      masthead(accent,false)
    }else if(layout===2){
      // A change of ink at every turn separates the directions. One
      // continuous stack of contour lines doubles as a page divider.
      masthead(fg,false)
      if(cover){
        headline([69,163,948,358],174)
        vector(212,[0,562,1080,287],accent,'Pleated fan')
        copy([80,879,914,277],67)
        invitation(1254,accent)
      }else{
        headline([73,205,933,315],152)
        copy([80,879,914,277],65)
        vector(212,[0,562,1080,287],reversed?secondary:ink,'Pleated fan')
        const x=(i%2?286:794)+(pattern-3)*18
        mark(x,709,209,reversed?accent:secondary,ink,bg)
        invitation(1254,fg)
      }
    }else{
      // A bookplate series with independent line art, folio and imprint.
      // The illustration changes to a large chapter number on inner leaves.
      masthead()
      if(cover){
        vector(scene,[95,192,890,419],ink,'Frontispiece')
        layer('box','Rule',[76,654,928,4],ink)
        headline([70,719,940,424],151,'center')
      }else{
        const x=279+pattern*6
        group('Number',['Chapter mark','Numéro de chapitre'],()=>{
          disc(x,383,371,reversed?secondary:accent)
          text('Numeral',[no,no],[x-183,262,366,284],232,ink,{face:r.heading,align:'center',bold:true,tracking:-9})
        })
        vector(editions[0].icon,[722,280,211,211],fg,'Emblem')
        layer('box','Rule',[76,620,928,4],fg)
        headline([70,675,942,247],121)
        copy([78,959,913,209],55)
      }
      invitation(1253,fg)
    }
    fitArtwork(page,'portrait',limits)
    // The shared renderer wraps at spaces. Keep paired punctuation with
    // its French phrase even when the line would otherwise end at the mark.
    for(let pass=0;pass<6;pass++){
      const orphans=compose(page,'portrait','fr').items.filter(item=>
        item.rows.some(row=>/^[?!»;:]|«$/.test(row.parts.map(p=>p.value).join('').trim())))
      if(!orphans.length)break
      for(const item of orphans)item.l.size=Math.floor(item.nominal*.98)
    }
    if (!cover && layout!==2) {
      const head=layers.find(l=>l.field==='title')!
      const body=layers.find(l=>l.field==='body')!
      const heights=(['en','fr'] as const).map(lang=>{
        const measured=compose(page,'portrait',lang)
        return measured.items.find(a=>a.l.field==='title')!.h/measured.h
      })
      const slack=Math.max(0,head.h!-Math.max(...heights))
      head.h!-=slack
      head.y!+=slack*.33
      body.y!-=slack*.67
    }
    return page
  })
  return {...createProject(),contentType:'carousel',pages,locale,format:'portrait',
    name:item.name+' · '+pages[0][locale].title.replaceAll('\n',' ')}
}
