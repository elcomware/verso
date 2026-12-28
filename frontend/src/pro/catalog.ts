import { patterns, patternDesign } from './PatternDesigns'
import {blankPage,createProject,type Format,type Locale,type Page,type Project} from '../model'
import type {Layer} from '../layers'
import {neutral} from '../brand'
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
const subtitles:Record<string,string>={coast:'THE NEW COLLECTION',casa:'STORIES FROM THE COAST',detail:'ORGANIC SILK   /   LOOK 03',offer:'AVAILABLE NOW',final:'EXPLORE THE COLLECTION',field:'VOL. 03 / BEGINNINGS',jazz:'LIVE / 20 JAN',forma:'THE SLING CHAIR',bloom:'FLOWER STUDIES',sound:'ACTIVE NOISE CONTROL',running:'05 KM / SUNDAYS',villa:'A WEEKEND BY THE SEA',brick:'ARCHITECTURE / N° 24',neroli:'BOTANICAL SKIN CARE',film:'RESORT 27 / ORA'}
const french:Record<string,string>={coast:'Lignes|côtières',casa:'Un autre|rythme.',detail:'Jeux de|lumière.',offer:'Soie au soleil',film:'Lignes|côtières',jazz:'JAZZ|DE NUIT',bloom:'En fleurs',field:'Sur le|terrain',running:'COURIR|ICI.',villa:'Un peu|plus longtemps.',clay:'Fait|à la main',menu:'À table',forum:'Voix du|design.'}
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
      'Grilled fish, charred lemon and a handful of fresh herbs. Served for two at dinner.',
      'Poisson grillé, citron rôti et herbes fraîches. À partager à deux au dîner.',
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
async function spread(page: Page, entry: Spread, index: number, total: number, format: Format, photograph: (id:string) => Promise<string>) {
  const [photo, title, frTitle, copy, frCopy] = entry
  const number = String(index + 1).padStart(2, '0') + '   /   ' + String(total).padStart(2, '0')
  page.en = { ...page.en, label: number, title, body: copy, caption: copy }
  page.fr = { ...page.fr, label: number, title: frTitle, body: frCopy, caption: frCopy }
  const wide = ['landscape', 'wide', 'cover'].includes(format),
    dark = index % 2 === 0
  const ink = dark ? '#FDF9F3' : '#241F19'
  const x = wide ? 0.48 : 0.065,
    w = wide ? 0.47 : 0.87
  const sans = ['running', 'forum', 'brick', 'forma'].includes(page.edition!)
  page.layers = [
    { id: 'paper', kind: 'box', x: 0, y: 0, w: 1, h: 1, ink: dark ? '#22241F' : '#F6F1E9' },
    {
      id: 'photograph',
      kind: 'image',
      name: 'Detail',
      photo: await photograph(photo),
      x: 0,
      y: 0,
      w: wide ? 0.42 : 1,
      h: wide ? 1 : 0.45,
      cropY: dark ? 0.73 : 0.35,
      cropX: index === 1 ? 0.3 : 0.72,
      zoom: 1 + index * 0.35,
    },
    {
      id: 'label',
      field: 'label',
      kind: 'text',
      x,
      y: wide ? 0.08 : 0.49,
      w,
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
      y: wide ? 0.23 : 0.56,
      w,
      h: 0.19,
      ink,
      face: sans ? 'DM' : 'CormorantGaramond',
      bold: sans,
      size: sans ? 78 : 96,
      tracking: -3,
      leading: 1,
      align: 'left',
    },
    {
      id: 'body',
      field: 'body',
      kind: 'text',
      x,
      y: wide ? 0.62 : 0.77,
      w,
      h: 0.2,
      ink,
      face: 'DM',
      size: 36,
      leading: 1.26,
      align: 'left',
    },
  ]
  return page
}
export async function buildDesign(id:string,format:Format=id==='film'||id==='running'?'story':'portrait',locale:Locale='en'):Promise<Project>{
 const brief=patterns.find(v=>v.id===id)
 if(brief)return patternDesign(brief,format,locale)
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
 page.en={...page.en,title,label:ora?'RESORT 27':item[2].toUpperCase(),footer,caption:ora?'Coastal Forms, Resort 27. Silk, sea air and a slower kind of morning. Explore the collection at the link in bio.':title.replaceAll('\n',' ')}
 page.fr={...page.fr,title:fr,label:page.en.label,footer:({coast:'LA NOUVELLE COLLECTION',casa:'RÉCITS DU LITTORAL',detail:'SOIE BIO / LOOK 03',offer:'DISPONIBLE',final:'DÉCOUVRIR LA COLLECTION'} as Record<string,string>)[code]||footer,caption:fr.replaceAll('\n',' ')}
 const ls:Layer[]=[]

 if(plain)ls.push({id:'paper',kind:'box',w:1,h:1,x:0,y:0,ink:maison.accent})
 else ls.push({id:'photograph',name:'Cover photo',kind:'image',photo:await photograph(img),x:k==='offer'?.06:0,y:k==='offer'?.18:['forma','brick'].includes(k)?.21:0,w:k==='offer'?.88:1,h:k==='offer'?.58:k==='brick'?.79:k==='forma'?.66:1,cropY:.5,locked:true})
 if(!plain&&!light)ls.push({id:'wash',kind:'box',name:'Gradient',x:0,y:0,w:1,h:1,opacity:.56,ink:'#2a150e'})
 const ink=light?'#221F1A':'#FFFFFF'
 const txt=(id:string,field:Layer['field'],x:number,y:number,w:number,size:number,face:Layer['face']='DM',extra:Partial<Layer>={}):Layer=>({id,kind:'text',field,x,y,w,h:.08,ink,face,size,align:'left',bold:true,tracking:Math.round(size*.14),...extra})
 if(ora&&!plain)ls.push(txt('wordmark',undefined,film?.09:.07,film?.10:.055,.35,film?94:67,'Display',{en:'ORA',fr:'ORA',name:'ORA logo',tracking:-4,bold:false,locked:true}))
 if(!upper&&!plain&&!film&&k!=='offer'&&k!=='detail')ls.push(txt('label','label',ora?.69:.06,.074,ora?.3:.86,27,'DM',{name:'Collection'}))
 if(footer)ls.push(txt('footer','footer',plain?.24:.071,['bloom','neroli'].includes(k)?.23:k==='brick'?.14:plain?.84:film?.855:.914,plain?.70:.82,24,'DM',{name:'Footer'}))
 if(k==='coast')ls.push(txt('arrow',undefined,.82,.875,.16,88,'Inter',{en:'⟶',fr:'⟶',tracking:0,name:'Arrow',bold:false}))
 const size=k==='coast'?244:plain?365:film?235:k==='jazz'?192:upper?154:k==='offer'?160:bold?146:190
 const pos=plain?.365:upper?.037:k==='coast'?.536:k==='offer'?.79:k==='jazz'?.39:film?.59:.585
 const italic=(s:string)=>!bold&&s.includes('\n')?[{from:s.indexOf('\n')+1,to:s.length,italic:true}]:[]
 ls.push(txt('title','title',plain?.07:.057,pos,k==='coast'?.68:.88,size,plain?'Display':['jazz','running'].includes(k)?'Narrow':bold?'DM':'CormorantGaramond',{name:title.replaceAll('\n',' '),bold,ink:['jazz','running'].includes(k)?'#F1FF61':k==='bloom'?'#9D280A':ink,tracking:-size*.048,leading:.83,h:k==='coast'?.314:Math.min(.95-pos,.48),runs:{en:italic(title),fr:italic(fr)}}))
 page.layers=ls;return page
 }))
 return {...createProject(),name:id==='sound'?'Sound in focus':item[1],pages,format,locale}
}
