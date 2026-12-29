import { captions, descriptions, frenchFoot, labels, subtitles } from './collectionCopy'
import { compose } from '../rendering/scene'
import { layoutFormat } from '../projects/formats'
import { fonts } from '../rendering/render'
import { fitArtwork } from './artFit'
import { patterns, patternDesign } from '../backgrounds/PatternDesigns'
import {blankPage,createProject,type Format,type Locale,type Page,type Project} from '../projects/model'
import type {Layer} from '../layers/layers'
import {neutral} from '../brand/brand'
import {covers,gallery,headlines,stock} from './Art'
export const maison={...neutral,name:'Maison Ora',accent:'#CA4225',ink:'#211E1B',paper:'#F6F1E9'}
export async function jpegSource(url:string){
 if(url.startsWith('data:image/jpeg;base64,'))return url
 const img=new Image(), c=document.createElement('canvas')
 try {
   img.src=url
   await img.decode()
   c.width=img.naturalWidth
   c.height=img.naturalHeight
   c.getContext('2d')!.drawImage(img,0,0)
   return c.toDataURL('image/jpeg',.93)
 } finally {
   c.width=0
   img.removeAttribute('src')
 }
}
const french:Record<string,string>={coast:'Lignes|côtières',casa:'Un autre|rythme.',detail:'Jeux de|lumière.',offer:'Soie au soleil',film:'Lignes|côtières',jazz:'JAZZ|DE NUIT',bloom:'En fleurs',sound:'Le son|en détail.',field:'Sur le|terrain',running:'COURIR|ICI.',villa:'Un peu|plus longtemps.',clay:'Fait|à la main',menu:'À table',forum:'Voix du|design.'}
// The cover is the first page. Subsequent pages use editable, localised copy
// and crop the collection's imagery as details, scenes or closing cards.
type Spread = [photo: string, title: string, frTitle: string, copy: string, frCopy: string]
const spreads: Record<string, Spread[]> = {
  bloom: [
    [
      'petal',
      'Choose a focal bloom',
      'La fleur principale',
      'Start with one open flower. Let it lean just over the rim of the vase.',
      'Choisissez une fleur épanouie et inclinez-la légèrement au bord du vase.',
    ],
    [
      'petal',
      'Build in layers',
      'Jouer sur les hauteurs',
      'Cut the next two stems at different heights so each flower has room to open.',
      'Coupez deux autres tiges à des hauteurs différentes pour laisser les fleurs s’ouvrir.',
    ],
    [
      'petal',
      'Leave a little air',
      'Laisser respirer',
      'Turn the vase slowly. Remove one stem wherever the petals crowd together.',
      'Tournez le vase lentement et retirez une tige là où les pétales se touchent.',
    ],
  ],
  forma: [
    [
      'chair',
      'The sling seat',
      'Une assise suspendue',
      'Seen in profile, the seat draws a single curve between two straight edges.',
      'De profil, l’assise dessine une courbe entre deux lignes droites.',
    ],
  ],
  running: [
    [
      'run',
      'MEET AT NINE',
      'RENDEZ-VOUS À 9 H',
      'Sunday at the park gates. We warm up together before the first kilometre.',
      'Dimanche à l’entrée du parc. On s’échauffe ensemble avant le premier kilomètre.',
    ],
    [
      'run',
      'FIVE TOGETHER',
      '5 KM ENSEMBLE',
      'Two laps of the park at a pace that leaves room for conversation. Bring a friend.',
      'Deux tours du parc à un rythme qui permet de discuter. Venez à deux.',
    ],
  ],
  villa: [
    [
      'arch',
      'A quiet arrival',
      'Arriver en douceur',
      'Drop your bags and follow the path down to the water before the sun sets.',
      'Posez vos valises et suivez le chemin vers la mer avant le coucher du soleil.',
    ],
    [
      'haven',
      'Morning in the courtyard',
      'Matin dans la cour',
      'Find a corner of shade for coffee and the first few pages of a book.',
      'Installez-vous à l’ombre pour un café et les premières pages d’un livre.',
    ],
    [
      'catch',
      'One last lunch',
      'Un dernier déjeuner',
      'Leave time for a long lunch before the journey home. Ask for the catch of the day.',
      'Avant le retour, prenez le temps de déjeuner. Demandez la pêche du jour.',
    ],
  ],
  brick: [
    [
      'facade',
      'Read the rhythm',
      'Trouver le rythme',
      'Count the repeated openings. Where does the spacing change, and what does it frame?',
      'Comptez les ouvertures. Où le rythme change-t-il et que révèle ce décalage ?',
    ],
    [
      'arch',
      'Follow the light',
      'Suivre la lumière',
      'Inside the arch, the line between light and shade reveals the depth of the wall.',
      'Sous l’arche, la limite entre ombre et lumière révèle l’épaisseur du mur.',
    ],
  ],
  field: [
    [
      'valley',
      'Before the climb',
      'Avant la montée',
      'From the valley floor, trace the ridge with your eye. Sketch its outline in one stroke.',
      'Depuis la vallée, suivez la crête du regard. Dessinez son profil d’un seul trait.',
    ],
    [
      'valley',
      'A second look',
      'Un autre regard',
      'Draw the same ridge on the way back. Compare the two sketches as the shadows lengthen.',
      'Au retour, dessinez de nouveau la crête. Comparez les croquis quand les ombres s’allongent.',
    ],
  ],
  menu: [
    [
      'catch',
      'The day’s catch',
      'La pêche du jour',
      'Grilled fish, fresh lime and a handful of fresh herbs. Served for two at dinner.',
      'Poisson grillé, citron vert et herbes fraîches. À partager à deux au dîner.',
    ],
  ],
  forum: [
    [
      'speaker',
      'Open conversation',
      'Parlons design',
      'Bring one project to the roundtable and tell us about a decision you would make differently today.',
      'Présentez un projet à la table ronde et racontez une décision que vous prendriez autrement aujourd’hui.',
    ],
  ],
}
// Paper, ink and accent are sampled from the subject of each sequence.
const palettes: Record<string,[string,string,string]>={
  bloom:['#FFF1D5','#542615','#AB3714'],forma:['#F8F0E5','#282424','#9D351E'],
  field:['#F3F0E2','#213C32','#8D4424'],villa:['#F6F2E9','#183E4A','#A34021'],
  menu:['#F0EAD7','#253C27','#8B3E16'],brick:['#EBEFF0','#24292C','#914323'],
  forum:['#EEF2E3','#142D2B','#17544A'],
}
async function spread(page: Page, entry: Spread, index: number, total: number, format: Format, photograph: (id:string) => Promise<string>) {
  const [photo, title, frTitle, copy, frCopy] = entry
  const number = String(index + 1).padStart(2, '0') + '   /   ' + String(total).padStart(2, '0')
  page.en = { ...page.en, label: number, title, body: copy, caption: copy,alt:descriptions[photo]?.[0]??copy }
  page.fr = { ...page.fr, label: number, title: frTitle, body: frCopy, caption: frCopy,alt:descriptions[photo]?.[1]??frCopy }
  const wide = ['landscape', 'wide', 'cover'].includes(layoutFormat(format)),
    dark = index % 2 === 0
  const [paper,base,accent]=palettes[page.edition!]??['#F6F1E9','#22241F','#664B35']
  const ink=dark?paper:base
  const x=wide?(dark?.055:.515):.065,w=wide?.43:.87
  const labelY=wide?.076:.515,titleY=wide?.251:.592
  const inset=!wide&&dark
  const story=['story','pin'].includes(layoutFormat(format))
  const rule=dark?paper:accent
  const sans = ['running', 'forum', 'brick', 'forma'].includes(page.edition!)
  page.layers = [
    { id: 'paper', kind: 'box', x: 0, y: 0, w: 1, h: 1, ink: dark ? base:paper },
    {
      id: 'photograph',
      kind: 'image',
      name: 'Detail',
      photo: await photograph(photo),
      x:wide&&dark?.54:inset?.065:0,
      y:inset?.05:0,
      w:wide?.46:inset?.87:1,
      h:wide?1:inset?.416:.466,
      cropY:photo==='speaker'?.24:dark?.73:.35,
      cropX:photo==='speaker'?.52:index===1?.3:.72,
      zoom:photo==='speaker'?1:1+index*.29,
    },
    {id:'progress',kind:'box',x:x+w*.4,y:labelY+.011,w:w*.60,h:.003,ink:rule,opacity:.33},
    {id:'current',kind:'box',x:x+w*.4,y:labelY+.011,w:w*.60*(index+1)/total,h:.004,ink:rule},
    {
      id: 'label',
      field: 'label',
      kind: 'text',
      x,
      y: labelY,
      w:w*.38,
      h: 0.06,
      ink,
      face: 'DM',
      size: 25,
      bold: true,
      tracking: 3,
      align: 'left',
    },
    {
      id: 'title',
      field: 'title',
      kind: 'text',
      x,
      y: titleY,
      w,
      h: 0.19,
      ink,
      face: sans ? 'DM' : 'CormorantGaramond',
      bold: sans,
      size: (sans ? 88 : 102)*(story?1.12:1),
      tracking: -3,
      leading: 1,
      align: 'left',
    },
    {
      id: 'body',
      field: 'body',
      kind: 'text',
      x,
      y: wide ? .575 : .762,
      w,
      h: 0.2,
      ink,
      face: 'DM',
      size: story?46:40,
      bold:false,
      leading: 1.26,
      align: 'left',
    },
  ]
  fitArtwork(page,format,{label:.05,title:wide?.285:.142,body:wide?.355:.181})
  // Place the paragraph from the taller translation, allowing one switch of
  // language without a paragraph colliding with a two-line heading.
  const h=Math.max(...(['en','fr'] as const).map(locale=>{
    const scene=compose(page,format,locale)
    return scene.items.find(o=>o.l.id==='title')!.h/scene.h
  }))
  page.layers.find(l=>l.id==='body')!.y=titleY+h+(wide?.039:.028)
  return page
}
export async function buildDesign(id:string,format:Format=id==='film'||id==='running'?'story':'portrait',locale:Locale='en'):Promise<Project>{
 const brief=patterns.find(v=>v.id===id)
 if(brief)return patternDesign(brief,format,locale)
 await fonts
 const item=gallery.find(v=>v[0]===id)??gallery[0],film=id==='film'
 const parts=id==='coast'?covers:film?['hero','veil','arch']:Array.from({length:item[3]},()=>id)
 // Repeated subjects share the same conversion only within this design.
 const sources = new Map<string,Promise<string>>()
 const photograph = (key:string) => {
   if (!sources.has(key)) sources.set(key,jpegSource(stock[key]))
   return sources.get(key)!
 }
 const pages=await Promise.all(parts.map(async(k,index)=>{
 const code=film?'film':k,ora=covers.includes(code)||film,light=['offer','forma','brick','bloom'].includes(k),plain=k==='final'
 const page:Page={...blankPage(ora?maison:neutral),edition:code,light,duration:film?[5,6,4][index]:5}
 const entry=spreads[id]?.[index-1]
 if(entry)return spread(page,entry,index,parts.length,format,photograph)
 const img=film?k:({casa:'arch',offer:'veil',detail:'veil'} as Record<string,string>)[k]||item[4]
 const upper=['forma','brick','bloom','neroli'].includes(k),bold=['jazz','running','sound','brick','forma','forum'].includes(k)
 const title=(film?index===0?'Resort|27':index===2?'ORA':headlines.film:headlines[code]??item[1]).replaceAll('|','\n')
 const fr=(film&&index!==1?title:(french[code]||title)).replaceAll('|','\n')
 const footer=subtitles[code]||''
 const label=ora?'RESORT 27':item[2].toUpperCase()
 const alt=descriptions[plain?'final':img]
 page.en={...page.en,title,label:labels[code]?.[0]??label,footer,alt:alt?.[0]??'',caption:captions[code]?.[0]??title.replaceAll('\n',' ')}
 page.fr={...page.fr,title:fr,label:labels[code]?.[1]??label,footer:frenchFoot[code]??footer,alt:alt?.[1]??'',caption:captions[code]?.[1]??fr.replaceAll('\n',' ')}
 const ls:Layer[]=[]

 if(plain)ls.push({id:'paper',kind:'box',w:1,h:1,x:0,y:0,ink:maison.accent})
 else ls.push({id:'photograph',name:'Cover photo',kind:'image',photo:await photograph(img),x:k==='offer'?.06:0,y:k==='offer'?.18:['forma','brick'].includes(k)?.21:0,w:k==='offer'?.88:1,h:k==='offer'?.58:k==='brick'?.79:k==='forma'?.66:1,cropY:.5,locked:true})
 if(!plain&&!light){
   const editorial=!ora&&!['jazz','running'].includes(k)
   ls.push({id:'wash',kind:'box',name:'Gradient',x:0,y:0,w:1,h:1,opacity:editorial?.52:.56,
     ink:editorial?'#11171B':'#2a150e',...(editorial&&{photoShade:true})})
 }
 const ink=light?'#221F1A':'#FFFFFF'
 const txt=(id:string,field:Layer['field'],x:number,y:number,w:number,size:number,face:Layer['face']='DM',extra:Partial<Layer>={}):Layer=>({id,kind:'text',field,x,y,w,h:.08,ink,face,size,align:'left',bold:true,tracking:Math.round(size*.14),...extra})
 if(ora&&!plain)ls.push(txt('wordmark',undefined,film?.09:.07,film?.10:.055,.35,film?94:67,'Display',{en:'ORA',fr:'ORA',name:'ORA logo',tracking:-4,bold:false,locked:true}))
 if(!upper&&!plain&&!film&&k!=='offer'&&k!=='detail')ls.push(txt('label','label',ora?.69:.06,.074,ora?.3:.86,27,'DM',{name:'Collection'}))
 if(footer)ls.push(txt('footer','footer',plain?.24:.071,['bloom','neroli'].includes(k)?.23:k==='brick'?.14:plain?.84:film?.855:.914,plain||k==='coast'?.70:.82,24,'DM',{name:'Footer'}))
 if(k==='coast')ls.push(txt('arrow',undefined,.82,.875,.16,88,'Inter',{en:'⟶',fr:'⟶',tracking:0,name:'Arrow',bold:false}))
 const size=k==='coast'?244:plain?365:film?235:k==='jazz'?192:upper?154:k==='offer'?160:bold?146:190
 const pos=plain?.365:upper?.037:k==='coast'?.536:k==='offer'?.79:k==='jazz'?.39:film?.59:.585
 const italic=(s:string)=>!bold&&s.includes('\n')?[{from:s.indexOf('\n')+1,to:s.length,italic:true}]:[]
 ls.push(txt('title','title',plain?.07:.057,pos,k==='coast'?.68:.88,size,plain?'Display':['jazz','running'].includes(k)?'Narrow':bold?'DM':'CormorantGaramond',{name:title.replaceAll('\n',' '),bold,ink:['jazz','running'].includes(k)?'#F1FF61':k==='bloom'?'#9D280A':ink,tracking:-size*.048,leading:.83,h:k==='coast'?.314:Math.min(.95-pos,.48),runs:{en:italic(title),fr:italic(fr)}}))
 page.layers=ls
 const shape=layoutFormat(format)
 const photo=ls.find(l=>l.id==='photograph')
 if(photo&&['wide','landscape','cover'].includes(shape)){
   photo.cropY=({speaker:.18,clay:.23,hero:.14,veil:.27,jazz:.24,valley:.28} as Record<string,number>)[img]??.5
 }
 // A profile banner has only a fifth of the portrait's height. Keep the
 // subject in its own frame so the headline never runs over a face.
 if(shape==='cover'&&photo&&!film&&k!=='running'){
   const panels:Record<string,string>={
     coast:'#42261F',casa:'#243D4F',detail:'#5F2418',bloom:'#FFF1D5',field:'#213C32',
     jazz:'#212024',forum:'#142D2B',sound:'#243B50',clay:'#442E26',villa:'#183E4A',
     menu:'#253C27',neroli:'#4C3F2C',
   }
   ls.unshift({id:'paper',kind:'box',x:0,y:0,w:1,h:1,ink:panels[k]??'#F6F0E7'})
   const shade=ls.findIndex(l=>l.id==='wash')
   if(shade>=0)ls.splice(shade,1)
   Object.assign(photo,{x:.52,y:0,w:.48,h:1})
   for(const l of ls){
     if(l.field==='title')Object.assign(l,{x:.06,y:.325,w:.41,size:Math.min(size,195),leading:1})
     if(l.field==='footer')Object.assign(l,{x:.063,y:.81,w:k==='coast'?.34:.39,size:46,tracking:1})
     if(l.field==='label')Object.assign(l,{x:ora?.302:.063,y:.103,w:ora?.17:.38,size:46,tracking:1})
     if(l.id==='arrow')Object.assign(l,{x:.422,y:.786,w:.08})
     if(l.id==='wordmark')Object.assign(l,{x:.06,y:.089,w:.19})
   }
   return fitArtwork(page,format,{title:.42,footer:.115,arrow:.13,label:.103,wordmark:.12})
 }
 const stop=k==='brick'?.13:k==='forma'?.196:upper?.214:plain?.804:k==='coast'?.866:.897
 return fitArtwork(page,format,{title:stop-pos,footer:.054,arrow:.111,wordmark:.1,label:.078})
 }))
 return {...createProject(),name:id==='sound'?'Sound in focus':item[1],pages,format,locale}
}
