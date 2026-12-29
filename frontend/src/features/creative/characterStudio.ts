import { defaults } from '../animation/timing.ts'
import type { ObjectMotion } from '../animation/objectMotion.ts'
import type { Layer } from '../layers/layers.ts'
import { blankPage, createProject, id, type Locale, type Page, type Project } from '../projects/model.ts'
import { finishOf, restyle, type Character } from '../video/characters/parts.ts'
import { presenters, wear } from '../video/characters/wardrobe.ts'
import type { Stage } from '../video/stage3d/validateStage.ts'

export const characterStudioName:[string,string]=['Character Studio','Studio de personnages']

// Two performances can share the same drawing without sharing layer IDs.
// The back and front arcs are separate so the planet occludes its own ring.
function planet(locale:Locale):Layer[]{
  const layers:Layer[]=[],group=id(),fr=locale==='fr'
  function ellipse(en:string,french:string,x:number,y:number,w:number,h:number,ink:string,options:Partial<Layer>){
    layers.push({id:id(),kind:'ellipse',name:fr?french:en,x:(257+x-w/2)/1920,y:(327+y-h/2)/1080,
      w:w/1920,h:h/1080,ink,folderId:group,folderName:fr?'Planète et anneau':'Ringed planet',...options})
  }
  function trace(startTime:number,drawDuration:number,strokeWidth:number,strokeColor:string,extra:Partial<ObjectMotion>={}):ObjectMotion{
    return {interactionType:'draw_trace',startTime,drawDuration,presenterEnabled:false,strokeWidth,strokeColor,
      fillMode:'none',easingCurve:'easeInOutQuad',lineCap:'round',...extra}
  }
  const top='M 5 500 C 5 226 226 5 500 5 C 774 5 995 226 995 500'
  const bottom='M 995 500 C 995 774 774 995 500 995 C 226 995 5 774 5 500'
  ellipse('Orbit, far side','Orbite arrière',0,0,379,112,'#805332',{angle:-22,outlineOnly:true,strokeWidth:4,motion:trace(2960,550,5,'#815337',{paths:[top]})})
  ellipse('Outline and light','Contour et lumière',0,0,243,243,'#91F8DC',{gradientInk:'#04334C',gradientAngle:58,strokeInk:'#165B69',strokeWidth:1.45,motion:trace(1550,1030,5,'#0A465A',{fillMode:'fade_in',fillDuration:485})})
  ellipse('Polar cap','Calotte polaire',-42,-71,76,16,'#D2FFF4',{angle:-27,opacity:.54,entrance:'fade',entranceDelay:2910,entranceDuration:360})
  ellipse('Upper cloud band','Bande nuageuse supérieure',-30,-54,139,6,'#CDF4E7',{angle:-22,opacity:.55,entrance:'fade',entranceDelay:3040,entranceDuration:310})
  ellipse('Lower cloud band','Bande nuageuse inférieure',35,67,109,6,'#19445A',{angle:-22,opacity:.28,entrance:'fade',entranceDelay:3240,entranceDuration:350})
  ellipse('Storm','Tempête',67,48,37,13,'#B8E3D3',{angle:-22,opacity:.53,entrance:'fade',entranceDelay:3150,entranceDuration:470})
  ellipse('Orbit, near side','Orbite avant',0,0,379,112,'#FFD783',{angle:-22,outlineOnly:true,strokeWidth:4,motion:trace(3510,530,6,'#FFDA8A',{paths:[bottom]})})
  ellipse('Moon','Lune',-127,94,40,40,'#FFECAC',{gradientInk:'#C2582B',gradientAngle:56,entrance:'pop',entranceDelay:4000,entranceDuration:430})
  ellipse('Outer moon','Lune extérieure',143,-145,29,29,'#FFEDAE',{gradientInk:'#B94A1D',gradientAngle:58,entrance:'pop',entranceDelay:4390,entranceDuration:440})
  return layers
}

// Voices, matching curves and speaker timing belong only to the project
// where they were recorded. Start each independent scene with a silent cast.
export function characterStudio(locale:Locale):Project{
  const [ada,eli]=presenters
  const tari:Character={model:'maya',skin:'deep',outfit:'coral',look:{
    name:'Tari',hair:'curls',hairColor:'silver',eyes:'almond',brows:'soft',nose:'broad',mouth:'smile',
    top:'hoodie',bottom:'slacks',shoes:'boots',finish:'ink',profile:'soft',facialHair:'smooth',accessory:'glasses',
  }}
  function shot(person:Character,duration:number,en:string,fr:string,action:Stage):Page{
    const page=blankPage()
    page.en.alt=en
    page.fr.alt=fr
    page.duration=duration
    const setting=finishOf(person.look)==='ink'?'illustrated':'studio'
    const stage:Stage={...wear({setting},'pip',person),...action,speaker:'none'}
    page.timing={...defaults,keys:[],stage}
    if(stage.pip==='point')page.layers=planet(locale)
    return page
  }
  const eliRoom:Stage={backdrop:'office'}
  const close:Stage={pip:'idle',camera:'pip',takeStart:0,takeDuration:9}
  const point:Stage={pip:'point',camera:'pair'}
  const read:Stage={pip:'look',camera:'pip'}
  const portrait=restyle(tari,'portrait')
  return {...createProject(),locale,name:characterStudioName[Number(locale==='fr')],contentType:'video',
    videoProject:true,format:'landscape',characters:[tari],pages:[
      shot(ada,9,'Ada walks and turns in 2D','Ada marche et tourne en 2D',{backdrop:'loft'}),
      shot(eli,9,'Eli walks and turns in 3D','Eli marche et tourne en 3D',eliRoom),
      shot(tari,3,'Tari in close-up, 2D','Gros plan sur Tari en 2D',close),
      shot(tari,6,'Tari points to a planet in 2D','Tari montre une planète en 2D',point),
      shot(portrait,3,'Tari in close-up, 3D','Gros plan sur Tari en 3D',close),
      shot(portrait,6,'Tari points to a planet in 3D','Tari montre une planète en 3D',point),
      shot(eli,4,'Eli reads a notebook','Eli lit un carnet',{...eliRoom,...read}),
      shot(tari,4,'Tari reads a notebook','Tari lit un carnet',read),
      shot(eli,11,'Eli approaches and returns','Eli s’avance et repart',{...eliRoom,pip:'roundTrip'}),
    ]}
}
