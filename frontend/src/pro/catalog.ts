import {blankPage,createProject,type Format,type Locale,type Page,type Project} from '../model'
import type {Layer} from '../layers'
import {neutral} from '../brand'
import {covers,gallery,headlines,stock} from './Art'
export const maison={...neutral,name:'Maison Ora',accent:'#CA4225',ink:'#211E1B',paper:'#F6F1E9'}
export async function jpegSource(url:string){
 if(url.startsWith('data:image/jpeg;base64,'))return url
 const img=new Image();img.src=url;await img.decode()
 const c=document.createElement('canvas'); c.width=img.naturalWidth;c.height=img.naturalHeight
 c.getContext('2d')!.drawImage(img,0,0)
 return c.toDataURL('image/jpeg',.93)
}
const subtitles:Record<string,string>={coast:'THE NEW COLLECTION',casa:'STORIES FROM THE COAST',detail:'ORGANIC SILK   /   LOOK 03',offer:'AVAILABLE NOW',final:'EXPLORE THE COLLECTION',field:'VOL. 03 / BEGINNINGS',jazz:'LIVE / 20 JAN',forma:'THE SLING CHAIR',bloom:'FLOWER STUDIES',sound:'ACTIVE NOISE CONTROL',running:'05 KM / SUNDAYS',villa:'A WEEKEND BY THE SEA',brick:'ARCHITECTURE / N° 24',neroli:'BOTANICAL SKIN CARE',film:'RESORT 27 / ORA'}
const french:Record<string,string>={coast:'Lignes|côtières',casa:'Un autre|rythme.',detail:'Jeux de|lumière.',offer:'Soie au soleil',film:'Lignes|côtières',jazz:'JAZZ|DE NUIT',bloom:'En fleurs',field:'Sur le|terrain',running:'COURIR|ICI.',villa:'Un peu|plus longtemps.',clay:'Fait|à la main',menu:'À table',forum:'Voix du|design.'}
export async function buildDesign(id:string,format:Format=id==='film'||id==='running'?'story':'portrait',locale:Locale='en'):Promise<Project>{
 const item=gallery.find(v=>v[0]===id)??gallery[0],film=id==='film'
 const parts=id==='coast'?covers:film?['hero','veil','arch']:Array.from({length:item[3]},()=>id)
 const pages=await Promise.all(parts.map(async(k,index)=>{
 const code=film?'film':k,ora=covers.includes(code)||film,light=['offer','forma','brick','bloom'].includes(k),plain=k==='final'
 const page:Page={...blankPage(ora?maison:neutral),edition:code,light,duration:film?[5,6,4][index]:5}
 const img=film?k:({casa:'arch',offer:'veil',detail:'veil'} as Record<string,string>)[k]||item[4]
 const upper=['forma','brick','bloom','neroli'].includes(k),bold=['jazz','running','sound','brick','forma','forum'].includes(k)
 const title=(film?index===0?'Resort|27':index===2?'ORA':headlines.film:headlines[code]??item[1]).replaceAll('|','\n')
 const fr=(film&&index!==1?title:(french[code]||title)).replaceAll('|','\n')
 const footer=subtitles[code]||''
 page.en={...page.en,title,label:ora?'RESORT 27':item[2].toUpperCase(),footer,caption:ora?'Coastal Forms, Resort 27. Silk, sea air and a slower kind of morning. Explore the collection at the link in bio.':title.replaceAll('\n',' ')}
 page.fr={...page.fr,title:fr,label:page.en.label,footer:({coast:'LA NOUVELLE COLLECTION',casa:'RÉCITS DU LITTORAL',detail:'SOIE BIO / LOOK 03',offer:'DISPONIBLE',final:'DÉCOUVRIR LA COLLECTION'} as Record<string,string>)[code]||footer,caption:fr.replaceAll('\n',' ')}
 const ls:Layer[]=[]

 if(plain)ls.push({id:'paper',kind:'box',w:1,h:1,x:0,y:0,ink:maison.accent})
 else ls.push({id:'photograph',name:'Cover photo',kind:'image',photo:await jpegSource(stock[img]),x:k==='offer'?.06:0,y:k==='offer'?.18:['forma','brick'].includes(k)?.21:0,w:k==='offer'?.88:1,h:k==='offer'?.58:k==='brick'?.79:k==='forma'?.66:1,cropY:.5,locked:true})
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
