import { blankPage, createProject, formatInfo, type Format, type Locale, type Project } from '../../projects/model'
import { layoutFormat } from '../../projects/formats'
import type { Field, Layer } from '../../layers/layers'
import type { Collection } from '../../catalog/guidedProjects'
import { fitArtwork } from '../../catalog/artFit'
import { alternateAlt, sections } from '../sections'
import { illustration } from './illustration'
import { stories } from './stories'

export function featuredPost(name:string) {
  const { graphicFirst=false, second=false, dark=false } = stories[sections[name].image]
  return { graphicFirst, second, dark }
}

// The gallery, preview, open copy and export all use these same text fields.
// Avoid a pre-flattened thumbnail or a different design per display language.
type PhotoLayout = {
  frame:'column'|'round'|'inset'|'plate'
  face:NonNullable<Layer['face']>
  ink:string; paper:string; accent:string
}
export function editorialPost(pack:Collection,format:Format,locale:Locale,dark:boolean,photo='',second=false,layout?:PhotoLayout):Project {
  const section=sections[pack.name], subject=section.image
  const story=stories[subject]
  const face=layout?.face??story.face
  const frame=layout?.frame??story.photo
  const [deep,cream,accent,gold]=section.colours
  const ink=layout?.ink??(dark?cream:deep), paper=layout?.paper??(dark?deep:cream)
  const spot=layout?.accent??(dark?gold:accent)
  const page=blankPage()
  page.fill=paper
  page.light=!dark
  for(const lang of ['en','fr'] as const){
    const [title,body,footer,caption]=story[lang]
    const headline=title.replace('\n',' ')
    const alt=photo?(second?alternateAlt[subject]:section.alt)[lang==='fr'?1:0]:''
    page[lang]={
      label:pack.brand,title,body,footer:footer.toUpperCase(),
      caption:headline+'\n\n'+body+'\n\n'+caption,
      alt:[alt,headline,body].filter(Boolean).join(' '),
    }
  }
  const shape=layoutFormat(format)
  const tall=shape==='story'||shape==='pin', square=shape==='square'
  const banner=shape==='cover', wide=banner||shape==='wide'||shape==='landscape'
  const [width,height]=formatInfo(format)
  const ratio=width/height
  const layers:Layer[]=[],limits:Record<string,number>={}
  page.layers=layers
  function box(id:string,x:number,y:number,w:number,h:number,colour:string,extra:Partial<Layer>={}) {
    layers.push({id,name:id,kind:'box',x,y,w,h,ink:colour,...extra})
  }
  function image(x:number,y:number,w:number,h:number,extra:Partial<Layer>={}){
    layers.push({id:'photograph',kind:'image',name:locale==='fr'?'Photo':'Photograph',photo,x,y,w,h,...extra})
  }
  function text(field:Field,x:number,y:number,w:number,h:number,size:number,colour:string,extra:Partial<Layer>={}) {
    const headline=field==='title', imprint=field==='label', folio=field==='footer'
    const names={title:['Headline','Titre'],label:['Brand','Marque'],body:['Subheading','Sous-titre'],footer:['Section','Rubrique']}
    layers.push({id:field,name:names[field][locale==='fr'?1:0],kind:'text',field,x,y,w,h,size,
      ink:colour,face:headline?face:folio?'Mono':'DM',
      tracking:headline?(wide?-1:-3):folio?2:0,
      bold:headline?!['Display','CormorantGaramond','PlayfairDisplay'].includes(face):imprint,
      leading:headline?(face==='Narrow'?.88:1):1.1,align:'left',...extra})
    limits[field]=h
  }
  function symbol(cx:number,cy:number,maxW:number,maxH:number){
    const w=Math.min(maxW,maxH/ratio),h=w*ratio
    illustration(layers,subject,[cx-w/2,cy-h/2,w,h],[ink,paper,spot,dark?accent:gold],locale==='fr')
  }
  const centre={align:'center'} as const
  if(wide){
    if(photo)image(.535,0,.465,1)
    else symbol(.768,.50,.43,.89)
    box('Divider',.487,.079,.013,.84,spot)
    text('label',.038,.063,.40,.107,65,ink)
    text('title',.036,.212,.426,.419,banner?158:179,ink)
    text('body',.038,.661,.41,.163,49,ink)
    text('footer',.038,.869,.424,.089,37,spot,{tracking:banner?.5:1})
  }else if(!photo){
    const top=story.art==='top', bottom=story.art==='bottom'
    text('label',.51,.039,.43,.055,tall?55:43,ink,{tracking:-1,align:'right'})
    text('footer',.061,.048,.41,.044,tall?31:26,spot)
    box('Rule',.06,.105,.88,.003,ink)
    if(top || bottom){
      const y=top?.149:.533
      text('title',.055,y,.901,.298,tall?235:203,ink)
      symbol(top?.71:.29,top?.691:.312,.53,.386)
      const x=top?.06:.57
      box('Keyline',x,top?.688:.170,.33,.009,spot)
      text('body',x,top?.721:.201,.357,.213,tall?49:42,ink,{leading:1.15})
    }else{
      symbol(.5,.305,.704,.337)
      text('title',.055,.501,.89,.274,tall?228:191,ink,centre)
      text('body',.114,.839,.772,.114,tall?53:43,ink,{...centre,leading:1.16})
    }
  }else if(frame==='cover'){
    image(0,0,1,1)
    box('Shadows',0,0,1,1,deep,{opacity:dark?.83:.64,photoShade:true})
    box('wash',0,0,1,1,dark?deep:'#151719',{opacity:.90})
    text('footer',.054,.048,.892,.042,tall?33:28,cream,centre)
    box('Rule',.056,.098,.888,.002,cream)
    text('label',.032,.112,.936,.161,tall?185:153,cream,
      {...centre,face:'CormorantGaramond',tracking:-4,bold:false})
    const y=.566
    text('title',.054,y,.9,.269,tall?217:182,cream,{tracking:-4})
    box('Accent',.06,.853,.115,.009,gold)
    text('body',.059,.881,.866,.093,tall?48:40,cream)
  }else if(frame==='column'){
    image(0,0,1,.624)
    box('Panel',.045,.498,.91,.46,paper)
    box('Edge',.045,.498,.91,.017,spot)
    text('label',.504,.549,.407,.052,46,ink,{align:'right'})
    text('footer',.074,.56,.405,.043,28,spot)
    text('title',.079,.625,.837,.204,tall?175:151,ink)
    text('body',.085,.852,.802,.094,tall?48:40,ink)
    if(!layout)page.fill=ink
  }else if(frame==='round'){
    text('label',.052,.037,.896,.115,tall?127:110,ink,
      {...centre,face:'Display',bold:false,tracking:-3})
    const w=square?.442:tall?.74:.57
    const h=w*ratio
    box('Tint',0,.288,1,.146,layout?.accent??(dark?accent:gold),{opacity:.69})
    image((1-w)/2,.365-h/2,w,h,{mask:'ellipse'})
    text('footer',.06,.625,.88,.042,tall?34:27,spot,centre)
    text('title',.06,.682,.88,.185,tall?151:131,ink,centre)
    text('body',.076,.89,.848,.089,tall?45:37,ink,centre)
  }else if(frame==='inset'){
    text('label',.525,.042,.42,.066,tall?57:46,ink,{tracking:-1,align:'right'})
    text('footer',.06,.055,.44,.05,tall?35:26,spot)
    box('Rule',.055,.116,.89,.003,spot)
    text('title',.049,.153,.902,.245,tall?205:168,ink)
    image(.055,.441,.89,.411)
    box('Accent',.055,.881,.047,.046,spot)
    text('body',.137,.878,.793,.102,tall?47:41,ink)
  }else{
    text('label',.052,.037,.896,.14,tall?149:126,ink,{face,bold:false,tracking:-3})
    image(.055,.198,.89,.488)
    box('Rule',.055,.717,.89,.003,spot)
    text('footer',.056,.748,.88,.047,tall?33:26,spot)
    text('title',.051,.795,.474,.176,tall?146:124,ink)
    text('body',.567,.803,.372,.161,tall?46:37,ink,{leading:1.16})
  }
  fitArtwork(page,format,limits)
  return {...createProject(),format,locale,name:pack.brand+' · '+page[locale].title.replace('\n',' '),pages:[page]}
}
