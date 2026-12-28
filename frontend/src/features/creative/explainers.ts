import {blankPage,createProject,id,type Project,type Locale} from '../projects/model.ts'
import {defaults} from '../animation/timing.ts'
import {parseCaptions} from '../animation/captions.ts'
import type {ObjectMotion} from '../animation/objectMotion.ts'
import type {Layer} from '../layers/layers.ts'
import {moonIds,contour} from '../layers/elements/elementPalette.ts'

const paper='#FFFCF3',night='#102C3B',gold='#FFBE49',teal='#0B796A',mint='#A2DED0'
type Tool=NonNullable<ObjectMotion['handAssetId']>
type Art=keyof typeof moonIds
// The original board uses a 1600 × 900 grid. Keep layers independent for
// recolouring, translation and reuse in other formats.
function board(n:number,locale:Locale){
  const dark=[1,4,8,11,12].includes(n),ink=dark?paper:contour,accent=dark?gold:teal
  const page=blankPage(),layers:Layer[]=[]
  page.timing={...defaults,keys:[],fps:60}
  page.fill=dark?night:paper
  page.duration=n?15:9
  page.layers=layers
  const hand=(s:number,d:number,tool:Tool,left:boolean):ObjectMotion=>({
    startTime:Math.round(s*1000),drawDuration:Math.round(d*1000),interactionType:'draw_trace',
    presenterEnabled:true,handAssetId:tool,handSide:left?'left':'right',handSize:82,
    shortCuff:true,skinTone:n%3===0?'medium':'dark',easingCurve:'easeInOutQuad',
  })
  function art(key:Art,x:number,y:number,w:number,s:number,d:number,tool:Tool='marker',left=false,
    type:ObjectMotion['interactionType']='draw_trace'){
    const motion=hand(s,d,tool,left)
    layers.push({id:id(),name:key.replace('-',' '),kind:'element',elementId:moonIds[key],ink:contour,
      x:x/1600,y:y/900,w:w/1600,h:w*.88/900,motion:{...motion,interactionType:type,
      presenterEnabled:type!=='pop',fillMode:dark?'instant_pop':'fade_in',fillDuration:230}})
  }
  function text(en:string,fr:string,x:number,y:number,w:number,size:number,s:number,color=ink,
    style:'title'|'note'|'label'|'body'='title',d=2,left=false){
    const note=style==='note'
    layers.push({id:id(),name:(locale==='fr'?fr:en).slice(0,48),kind:'text',en,fr,ink:color,
      x:x/1600,y:y/900,w:w/1600,size:size/.9,face:note?'Caveat':style==='title'?'Fraunces':'Manrope',
      bold:true,leading:1.06,tracking:style==='label'?1.6:0,
      motion:note?{...hand(s,d,dark?'chalk':'pen',left),writeMode:'character_by_character'}:
        {startTime:Math.round(s*1000),interactionType:'rise',drawDuration:500}})
  }
  switch(n){
    case 0:
      text('MY FIRST DOODLE','MON PREMIER DESSIN',102,173,750,28,.05,teal,'label')
      art('plane',820,138,675,.32,3.7)
      text('Begin with\na sketch.','Un dessin\npour débuter.',96,260,811,101,.36)
      text('Where will it go?','Où ira-t-il ?',100,582,750,74,4.75,teal,'note',2.6,true)
      break
    case 1:
      text('MONDAY   /   9 AM','LUNDI   /   9 H',104,107,790,27,.05,mint,'label')
      text('The Moon','La Lune',97,167,760,120,.22,gold)
      text('That Almost\nMissed Class','a failli rater\nla classe',98,307,768,98,.65)
      art('moon',897,33,581,.34,4.9)
      art('class',885,458,610,7.15,4.5,'pen')
      text('28 pencils. One promise.','28 crayons. Une promesse.',99,612,810,59,12.08,mint,'note',2.16,true)
      break
    case 2:
      text('“You’ll see the moon','« Vous verrez la Lune',695,124,870,72,.20)
      text('so close …”','de si près… »',695,210,830,85,.68,teal)
      art('teacher',49,178,659,.32,5.3,'marker',true)
      art('desk',792,318,446,6.06,3.25,'stylus')
      text('?','?',1321,343,171,145,10.26,'#CB432A','note',1)
      text('Where’s the projector?','Où est le projecteur ?',719,724,846,65,12.42,teal,'note',1.82)
      break
    case 3:
      art('plane',1050,97,459,.22,2.7,'stylus')
      text('Staff group','Groupe de l’école',106,107,939,94,.12)
      text('FRIDAY   /   3:15 PM','VENDREDI   /   15 H 15',114,258,903,26,1.2,teal,'label')
      text('“Can someone bring the projector','« Qui peut apporter le projecteur',116,386,1028,52,5.6,ink,'body')
      text('on Monday morning?”','lundi matin ? »',116,465,1060,58,6.63,teal,'body')
      text('Three replies','Trois réponses',877,647,697,71,12.13,teal,'note',1.92)
      break
    case 4:
      art('school',51,95,434,.22,1.27,'hand',true,'hand_slide_in')
      text('THE OFFICE','LE BUREAU',144,500,418,27,.7,mint,'label')
      art('tech',1097,86,448,3.43,1.13,'hand',false,'hand_place')
      text('BEN','BEN',1271,500,303,27,3.7,mint,'label')
      art('projector',596,191,408,6.55,3.05)
      text('Who said yes?','Qui a dit oui ?',407,626,1130,105,11.85)
      break
    case 5:
      text('A lamp and a ball','Une lampe et un ballon',96,109,1064,81,.16)
      art('lamp',73,231,663,.32,5.02,'marker',true)
      text('a crescent!','un croissant !',686,315,384,61,5.86,teal,'note',1.72)
      art('girl',1077,112,462,9.34,1.02,'hand',false,'hand_slide_in')
      text('“Can we still see','« Et si on regardait',803,573,767,66,10.67)
      text('the craters?”','les cratères ? »',850,660,709,95,11.65,teal,'note',2.51)
      break
    case 6:
      text('At break …','À la pause…',107,113,740,84,.08)
      art('teacher-worry',35,268,608,.22,1.13,'hand',true,'hand_slide_in')
      text('01   /   Who?','01   /   Qui ?',769,189,769,76,5.17,ink,'note',1.68,true)
      text('02   /   What will they do?','02   /   Que faire ?',769,373,798,63,8.74,ink,'note',2.16)
      text('03   /   How will I know?','03   /   Quelle preuve ?',769,558,790,68,11.53,teal,'note',2.6)
      break
    case 7:
      text('TUESDAY’S LESSON','LA LEÇON DE MARDI',109,138,700,27,.14,teal,'label')
      text('Ask one person.','Une personne.',102,207,774,87,.62)
      art('tech',829,137,690,.23,4.76)
      text('“Ben, could you set up','« Ben, tu peux installer',115,403,741,49,6.95,ink,'body')
      text('the projector in Room Four?”','le projecteur en salle 4 ? »',115,465,750,43,7.82,teal,'body')
      text('Yes, I’ll do it.','Oui, je m’en occupe.',147,638,720,79,11.23,teal,'note',2.73,true)
      break
    case 8:
      art('projector',80,197,592,.3,4.72,'marker',true)
      text('What does','Quand est-ce',748,113,826,84,.2)
      text('ready look like?','prêt ?',748,214,838,89,.77,gold)
      text('8:45 am','8 h 45',763,403,425,92,6.92,mint,'note',1.68)
      art('moon',1150,325,347,9.14,1.79,'stylus',false,'scribble_reveal')
      text('15 minutes to spare','15 minutes de marge',715,707,878,64,11.24)
      break
    case 9:
      art('projector',58,72,481,.26,2.84,'marker',true)
      art('cable',104,485,373,5.16,1.86,'stylus',true)
      art('moon',760,96,602,7.64,2.07,'hand',false,'scribble_reveal')
      text('Good thing we checked.','On a bien fait de vérifier.',581,693,950,76,10.95,teal,'note',3.23)
      break
    case 10:
      art('moon',131,157,444,1.79,2.17,'marker',true)
      art('plane',682,61,224,6.88,.73,'pen',false,'pop')
      art('teacher',934,225,601,7.31,1.38,'hand',false,'hand_slide_in')
      text('Room Four','La salle 4',190,593,534,54,8.76,ink,'body')
      text('is ready.','est prête.',190,663,534,54,9.27,teal,'body')
      text('Delivered!','Envoyé !',606,395,423,74,11.44,teal,'note',2.16)
      break
    case 11:
      art('moon',661,62,865,.03,1.63,'pen',false,'pop')
      text('TUESDAY   /   9 AM','MARDI   /   9 H',116,94,580,27,.34,mint,'label')
      art('girl',47,397,536,.64,3.62,'marker',true)
      text('“A giant','« Une grande',102,161,630,85,4.46)
      text('footprint!”','empreinte ! »',102,272,645,97,4.85,gold,'note',1.93)
      art('sketch',470,532,389,10.74,3.55,'stylus',true)
      break
    case 12:
      text('Your next request','La prochaine fois',101,91,1010,91,.16,gold)
      art('plane',1211,20,241,.13,1.3,'hand',false,'hand_slide_in')
      text('01   Who said yes?','01   Qui a dit oui ?',113,279,947,54,4.9,ink,'body')
      text('02   What does ready look like?','02   Quand est-ce prêt ?',113,403,956,51,6.52,ink,'body')
      text('03   Who will hear back?','03   Qui sera prévenu ?',113,527,951,54,8.28,ink,'body')
      art('moon',1094,177,359,3.97,1,'pen',false,'pop')
      art('school',1043,455,457,9.06,3.33)
      text('The moon made it to class.','La Lune est arrivée en classe.',98,697,999,73,12.79,gold,'note',1.73,true)
      break
  }
  for(const lang of ['en','fr'] as const){
    const copy=layers.filter(l=>l.kind==='text').map(l=>l[lang]!)
    Object.assign(page[lang],{title:copy[0],body:copy.slice(1).join('\n'),alt:copy.join(' ')})
  }
  return page
}

function film(locale:Locale,name:string,pages:Project['pages']):Project {
  return {...createProject(),locale,name,pages,contentType:'video',format:'landscape',videoProject:true,platform:'Other'}
}
export function doodleStarter(locale:Locale){
  return film(locale,locale==='fr'?'Animation dessinée':'Doodle animation',[board(0,locale)])
}
export function moonFilm(locale:Locale,subtitles:string):Project{
  return {...film(locale,locale==='fr'?'La Lune a failli rater la classe':'The Moon That Almost Missed Class',
    Array.from({length:12},(_,i)=>board(i+1,locale))),captions:{burn:false,cues:parseCaptions(subtitles)}}
}
