import {speechCurves} from './speechCurves'
import {speech} from './speech'
import type { Stage,Action } from '../stage3d/validateStage'
import { createProject, blankPage, type Page, type Project, type Locale } from '../../projects/model'
import { defaults } from '../../animation/timing'
import type { Layer,Field } from '../../layers/layers'

type Shot=[string,string,Stage['setting'],Stage['camera'],Stage['move'],Action,Action]
export const dialogue:Shot[]=[
 ["Nori, look! The ferry's turning. Why isn't our light turning too?","Nori, regarde ! Le ferry tourne. Pourquoi notre feu ne tourne plus ?",'deck','pair','track','walk','look'],
 ["The lamp's still warm. Something's jammed down in the drive.","La lampe est encore chaude. Le mécanisme doit être bloqué.",'lantern','nori','dolly','look','point'],
 ["Three bolts, two springs, and one very cold cup of tea.","Trois boulons, deux ressorts et une tasse de thé glacé.",'workshop','pip','orbit','reach','fix'],
 ["Keep the tea. We'll need it when we're done.","Garde le thé. On en aura besoin après.",'workshop','pair','pull','idle','wave'],
 ["Wait. There's a tooth missing from the big wheel.","Attends. Il manque une dent à la grande roue.",'workshop','gears','dolly','point','look'],
 ["Good eyes, Pip. Can you see where it fell?","Bien vu, Pip. Tu vois où elle est tombée ?",'workshop','nori','orbit','look','reach'],
 ["I can reach it. Just hold the ladder steady.","Je peux l’attraper. Tiens bien l’échelle.",'workshop','wide','track','reach','fix'],
 ["Easy now. That brass pin holds the whole thing together.","Doucement. Cette goupille en laiton tient le tout.",'workshop','pair','dolly','fix','worry'],
 ["Oh! That wasn't a tooth. That was the whole wheel.","Oh ! Ce n’était pas une dent. C’était la roue entière.",'workshop','gears','pull','worry','look'],
 ["Well. At least we know what fell.","Eh bien. Au moins, on sait ce qui est tombé.",'workshop','nori','still','hide','point'],
 ["What if we use my spare? It's almost the right size.","Et si on prenait ma roue de secours ? Elle a presque la bonne taille.",'workshop','pip','orbit','point','look'],
 ["That's your walking wheel. If we take it out...","C’est ta roue de marche. Si on la retire…",'workshop','pair','dolly','idle','worry'],
 ["Then I won't be able to walk. I know.","Je ne pourrai plus marcher. Je sais.",'workshop','pip','still','worry','idle'],
 ["There's always another way. Give me a moment.","Il y a toujours une autre solution. Attends un peu.",'lantern','nori','pull','look','fix'],
 ["Listen. The ferry's horn. She's closer to the rocks.","Écoute. La sirène du ferry. Il se rapproche des rochers.",'deck','wide','orbit','point','look'],
 ["All right. But we do this together. Hold my shoulder.","D’accord. Mais on le fait ensemble. Tiens mon épaule.",'workshop','pair','dolly','reach','reach'],
 ["Turn my wheel by hand. I'll count the flashes.","Tourne ma roue à la main. Je compte les éclats.",'workshop','gears','orbit','point','fix'],
 ["You count. I'll turn. Ready when you are.","Tu comptes. Je tourne. Quand tu veux.",'workshop','nori','dolly','look','fix'],
 ["One. Two. Three. Now let go!","Un. Deux. Trois. Maintenant, lâche !",'lantern','pair','track','cheer','reach'],
 ["Come on, little light. All the way round.","Allez, petite lumière. Fais le tour complet.",'lantern','lantern','orbit','look','look'],
 ["She's turning! Nori, she saw us!","Il tourne ! Nori, il nous a vus !",'deck','pip','pull','cheer','wave'],
 ["And now we have a small problem with your landing gear.","Et maintenant, on a un petit problème avec ton train d’atterrissage.",'deck','pair','still','look','point'],
 ["Can we borrow a wheel from the tea trolley?","On peut emprunter une roue au chariot à thé ?",'deck','pip','dolly','wave','look'],
 ["I was hoping you'd say that. I'll get the tea.","J’espérais que tu dirais ça. Je vais chercher le thé.",'deck','wide','pull','wave','walk'],
]
const text=(field:Field,y:number,size:number,ink:string,face:Layer['face']='DM'):Layer=>
  ({id:field,name:field,kind:'text',field,x:.06,w:.88,y,align:'center',size,ink,face,bold:face!=='Fraunces'})
function shot(stage:Stage,duration:number,alt:string):Page{
  const page=blankPage()
  for(const c of [page.en,page.fr]){c.alt=alt;c.caption=alt}
  return {...page,light:false,shade:0,duration,fill:'#112D39',
    timing:{...defaults,effect:'None',fps:24,keys:[],stage}}
}
function card(stage:Stage,duration:number,english:string[],french:string[],roll=false){
  const page=shot(stage,duration,english.join(' · '))
  for(const [c,[label,title,body]] of [[page.en,english],[page.fr,french]] as const)Object.assign(c,{label,title,body})
  page.layers=[
    {id:'wash',name:'Shade',kind:'box',x:0,w:1,y:0,h:1,ink:'#061827',opacity:roll?.76:.4},
    text('label',.306,30,'#FFD48C','SpaceGrotesk'),
    text('title',.383,roll?94:125,'#FFF9EA','Fraunces'),
    text('body',.59,35,'#E6F7F7'),
  ]
  page.timing={...page.timing!,effect:'Title fade',seconds:1.25,roll}
  return page
}
export function beam(locale:Locale):Project{
  const opening=card({setting:'coast',camera:'aerial',move:'dolly',palette:'sunset',wind:.46,light:'off'},10,
    ['VERSO   /   SHORT FILMS','The Last Beam','A lighthouse story'],['VERSO   /   COURTS MÉTRAGES','Le dernier rayon','Une histoire de phare'])
  const pages=[opening]
  const cues={en:[] as {start:number;end:number;text:string}[],fr:[] as {start:number;end:number;text:string}[]}
  dialogue.forEach(([en,fr,setting,camera,move,pip,nori],i)=>{
    const speaker=i%2?'nori':'pip'
    const stage:Stage={setting,camera,move,speaker,pip,nori,talkFrom:speech[i][0],talkUntil:speech[i][1],speechCurve:speechCurves[i],seed:i+1,
      wind:i<7?.35:i<19?.88:.22,palette:i<6?'sunset':i<15?'dusk':'night',
      gear:i<8?'stuck':i===8?'fall':i===16?'lift':i>16?'turning':'fallen',
      light:i<17?'off':i<19?'flicker':i===19?'ignite':'on'}
    const page=shot(stage,11,en)
    page.fr.alt=fr
    page.fr.caption=fr
    page.timing!.dissolve=[0,2,13,14,15,18,20].includes(i)?.4:0
    pages.push(page)
    const start=10000+i*11000+900,end=start+6400
    cues.en.push({start,end,text:en})
    cues.fr.push({start,end,text:fr})
  })
  const coast:Stage={setting:'coast',camera:'aerial',move:'pull',palette:'night',wind:.12,light:'on'}
  pages.push(shot(coast,6,'The beacon sweeps the coast.'))
  pages.push(card(coast,10,['VOICE CAST','Pip   &   Nori','Original synthetic voices'],['VOIX','Pip   &   Nori','Voix de synthèse originales'],true))
  pages.push(card({...coast,move:'orbit'},10,['ANIMATION   /   SOUND','Verso Studio','A film by Elcomware'],['ANIMATION   /   SON','Verso Studio','Un film Elcomware'],true))
  return {...createProject(),locale,contentType:'video',videoProject:true,format:'landscape',
    name:locale==='fr'?'Le dernier rayon':'The Last Beam',pages,
    captions:{burn:true,cues:cues.en},captionsFr:{burn:true,cues:cues.fr}}
}
