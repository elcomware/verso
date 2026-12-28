import { blankPage,createProject,type Locale,type Project } from '../projects/model'
import type {Layer} from '../layers/layers'
import {fitArtwork} from './artFit'

export const kinds=['Blank','Genogram','Flowchart','Org Chart','Mind Map','Brainstorming','Kanban',
  'Gantt Chart','Monthly Timeline','SWOT Analysis','Infographic','Carousel']
export const frenchKinds=['Vierge','Génogramme','Logigramme','Organigramme','Carte mentale','Remue-méninges','Kanban',
  'Diagramme de Gantt','Calendrier mensuel','Analyse SWOT','Infographie','Carrousel']

const examples=[
  ['',''],
  ['Manuel|Clara|Hugo|Camille|Luisa','Manuel|Clara|Hugo|Camille|Luisa'],
  ['Submit the proof|Approved?|Return to the designer|Send to print','Soumettre le bon à tirer|Validé ?|Renvoyer au graphiste|Lancer l’impression'],
  ['Creative director|Design|Production|Editorial','Direction artistique|Création|Production|Rédaction'],
  ['Open studio|Guest artists|Guided tours|Exhibits|Workshops','Portes ouvertes|Artistes invités|Visites guidées|Expositions|Ateliers'],
  ['Invite a local maker|Show a first sketch|Film a studio tour|Share a failed idea|Compare two materials|Let readers choose',
    'Inviter un artisan|Montrer un premier croquis|Filmer la visite de l’atelier|Partager un essai raté|Comparer deux matériaux|Faire voter le public'],
  ['Print the catalogue|Mail invitations|Edit the artist profiles|Proof the cover|Book the venue|Confirm the artists',
    'Imprimer le catalogue|Envoyer les invitations|Relire les portraits|Vérifier la couverture|Réserver la salle|Confirmer les artistes'],
  ['Interviews|First draft|Copy edit|Publication','Entretiens|Rédaction|Révision|Publication'],
  ['Scout the route|Brief the guides|Open reservations|Welcome the first group',
    'Repérer le parcours|Former les guides|Ouvrir les réservations|Accueillir le premier groupe'],
  ['Loyal local readers|One delivery van|New campus nearby|Rising paper costs',
    'Lecteurs locaux fidèles|Un seul véhicule de livraison|Nouveau campus à proximité|Hausse du prix du papier'],
]
export const entries=(mode:number,fr:boolean)=>examples[mode][fr?1:0].split('|')
const themes=[
  ['','','','',''],
  ['#F7F3EB','#263D39','#05695E','#AC4933','#DFE9E1'],
  ['#172E42','#F8F5EE','#93DDCE','#FFBB83','#284359'],
  ['#EEF3F5','#1C3955','#234F86','#A4392D','#D7E4EF'],
  ['#EDEBDC','#373929','#3E5945','#9D3F25','#DBDDC8'],
  ['#FAEFE0','#401F2F','#82353A','#934023','#EFD7B6'],
  ['#F0F4F3','#1C343B','#245E59','#A13F27','#D9E6E1'],
  ['#202238','#F6F3FD','#BDB9FF','#FFB186','#343956'],
  ['#ECF2F6','#183C4C','#105966','#994422','#D5E5ED'],
  ['#FAF7F1','#242E37','#205F57','#9B402B','#E1EAE6'],
]
const headings=[
  ['',''],['Family records','Registre familial'],['Print production','Impression'],
  ['Studio team','Équipe de création'],['Event planning','Organisation'],['Studio stories','Récits d’atelier'],
  ['Exhibition launch','Vernissage'],['Editorial schedule','Planning éditorial'],['Walking tours','Visites à pied'],
  ['Local bookshop','Librairie de quartier'],
]
export const strengths=['Strengths','Weaknesses','Opportunities','Threats']
export const strengthsFr=['Forces','Faiblesses','Opportunités','Menaces']
export const stages=['To do','In progress','Done']
export const stagesFr=['À faire','En cours','Terminé']

export function diagram(mode:number,name:string,rows:string[],month=0,symbols=[1,2,1,0,2],locale:Locale='en'):Project{
  const page=blankPage()
  const doc:Project={...createProject(),contentType:'diagram',name,locale,pages:[page]}
  if(!mode)return doc
  const [paper,ink,accent,warm,pale]=themes[mode]
  page.fill=paper
  const dark=mode===2||mode===7
  const layers:Layer[]=[]
  page.layers=layers
  const limits:Record<string,number>={}
  const title=name===(locale==='fr'?frenchKinds:kinds)[mode]?[kinds[mode],frenchKinds[mode]]:[name,name]
  const original=entries(mode,locale==='fr')
  const sample=rows.every((text,i)=>original[i]===text)
  const copy=rows.map((text,i)=>sample?[entries(mode,false)[i],entries(mode,true)[i]]:[text,text])
  const box=(id:string,x:number,y:number,w:number,h:number,col=accent,kind:Layer['kind']='box',angle=0)=>{
    layers.push({id,name:id.replaceAll('-',' '),kind,x,y,w,h,ink:col,angle})
  }
  const dot=(id:string,x:number,y:number,d:number,col=accent)=>box(id,x-d/2,y-d*.4,d,d*.8,col,'ellipse')
  const line=(id:string,x:number,y:number,w:number,col=accent)=>box(id,x,y,w,.003,col,'line')
  const stem=(id:string,x:number,y:number,h:number,col=accent)=>box(id,x-.005,y,.01,h,col,'line')
  const text=(id:string,value:string[],x:number,y:number,w:number,h:number,size:number,col=ink,align:Layer['align']='left',extra:Partial<Layer>={})=>{
    layers.push({id,kind:'text',name:id.replaceAll('-',' '),x,y,w,h,size,align,face:'DM',bold:true,
      leading:1.1,ink:col,en:value[0],fr:value[1],...extra})
    limits[id]=h
  }
  const number=(id:string,i:number,x:number,y:number,col=accent)=>{
    const n=String(i+1).padStart(2,'0')
    text(id,[n,n],x,y,.095,.05,29,col,'left',{face:'Mono',bold:false})
  }
  const card=(i:number,x:number,y:number,w:number,h:number,col:string,fg:string,size=39)=>{
    box('Panel-'+i,x,y,w,h,col)
    text('Entry-'+i,copy[i],x+.012,y+h*.34,w-.024,h*.61,size,fg,'center')
  }
  const muted=dark?'#72879D':'#98B2B2'
  const heading=sample?headings[mode]:['Planning','Planification']
  const label=heading.map(w=>w.toUpperCase())
  for(const [i,lang] of (['en','fr'] as const).entries()){
    const summary=[title[i],...copy.map(c=>c[i])].join('\n')
    Object.assign(page[lang],{title:title[i],label:label[i],caption:summary,alt:summary})
  }
  text('Category',label,.062,.055,.75,.041,25,accent,'left',{field:'label',tracking:3})
  // A single editable title, rather than a second copy of the diagram type.
  text('Heading',title,.058,.105,.89,.111,104,ink,'left',{field:'title',face:mode===1||mode===5||mode===8?'Fraunces':'DM',tracking:-3})
  line('Header-rule',.063,.235,.874,muted)
  if(mode===1){
    line('Union',.28,.365,.44)
    stem('Descent',.5,.365,.235)
    line('Siblings',.187,.6,.626)
    const member=(x:number,y:number,i:number)=>{
      const type=symbols[i]??0,d=type===0?.101:.14
      const c=i<2?accent:warm
      if(type===2)dot('Circle-'+i,x,y,d,c)
      else box('Symbol-'+i,x-d/2,y-d*.4,d,d*.8,c,'box',type===0?45:0)
      text('Person-'+i,copy[i],x-.138,y+.08,.276,.092,42,ink,'center')
    }
    member(.28,.365,0);member(.72,.365,1)
    for(let i=0;i<3;i++){
      const x=.187+i*.313
      stem('Child-'+i,x,.6,.12)
      member(x,.72,2+i)
    }
  }else if(mode===2){
    stem('Review',.5,.354,.28,muted)
    line('Outcomes',.268,.634,.464,muted)
    card(0,.22,.284,.56,.116,accent,paper,42)
    box('Decision',.394,.444,.212,.1696,warm,'box',45)
    text('Question',copy[1],.402,.515,.196,.054,34,paper,'center')
    for(let i=0;i<2;i++){
      const x=.06+.464*i
      stem('Branch-'+i,x+.208,.634,.099,muted)
      text('Outcome-'+i,i?['YES','OUI']:['NO','NON'],x+.227,.664,.161,.045,26,ink)
      card(i+2,x,.733,.416,.125,i?accent:pale,i?paper:ink,36)
    }
  }else if(mode===3){
    stem('Director-link',.5,.47,.11)
    line('Reporting-line',.198,.58,.604)
    card(0,.22,.324,.56,.146,accent,paper,44)
    for(let i=0;i<3;i++){
      const x=.062+i*.302
      stem('Team-link-'+i,x+.136,.58,.113)
      box('Team-'+i,x,.692,.272,.14,pale)
      box('Team-accent-'+i,x,.692,.272,.007,i===1?warm:accent)
      text('Team-name-'+i,copy[i+1],x+.012,.743,.248,.079,38,ink,'center')
    }
  }else if(mode===4){
    stem('Vertical',.5,.38,.404,muted)
    line('Horizontal',.2,.58,.6,muted)
    dot('Topic',.5,.58,.276,accent)
    text('Subject',copy[0],.385,.56,.23,.074,41,paper,'center')
    for(const [i,[x,y]] of [[.5,.34],[.5,.82],[.2,.58],[.8,.58]].entries()){
      card(i+1,x-.145,y-.055,.29,.11,i<2?pale:warm,i<2?ink:paper,35)
    }
  }else if(mode===5||mode===9){
    const swot=mode===9
    rows.forEach((_,i)=>{
      const x=.062+(i%2)*.45,y=.283+Math.floor(i/2)*(swot?.3:.201)
      const color=i%2?warm:accent
      box('Panel-'+i,x,y,.424,swot?.274:.181,swot?(i%2?'#F4E6DE':pale):['#FFF9F1','#F1D7B9','#F1D7B9','#FFF9F1'][i%4])
      if(swot){
        box('Rule-'+i,x,y,.424,.006,color)
        text('Category-'+i,[strengths[i],strengthsFr[i]],x+.027,y+.036,.37,.068,39,color)
      }else number('Idea-'+i,i,x+.023,y+.019,color)
      text('Entry-'+i,copy[i],x+.023,y+(swot?.121:.061),.37,swot?.135:.108,swot?47:39,ink,'left',
        {face:'Fraunces',bold:false})
    })
  }else if(mode===6){
    for(let i=0;i<3;i++){
      const x=.058+i*.302,c=[ink,warm,accent][i]
      box('Column-'+i,x,.292,.28,.563,pale)
      box('Status-'+i,x,.292,.28,.095,c)
      text('Label-'+i,[stages[i],stagesFr[i]],x+.015,.324,.25,.052,34,paper,'center')
      for(let j=0;j<2;j++){
        const n=i*2+j,y=.407+j*.22
        box('Card-'+n,x+.014,y,.252,.202,'#FFFFFF')
        number('Task-'+n,n,x+.033,y+.021,c)
        text('Entry-'+n,copy[n],x+.033,y+.067,.215,.125,33,ink)
      }
    }
  }else if(mode===7){
    rows.forEach((_,i)=>{
      const x=.373+i*.14,y=.394+.122*i
      box('Week-'+i,x,.289,.131,.544,pale)
      text('Period-'+i,['W'+(i+1),'S'+(i+1)],x,.312,.131,.042,31,ink,'center',{face:'Mono'})
      text('Task-'+i,copy[i],.063,y+.017,.292,.07,35)
      if(i<3)stem('Link-'+i,x+.126,y+.047,.105,muted)
      box('Duration-'+i,x+.007,y,i===3?.118:.157,.066,i%2?warm:accent)
    })
  }else if(mode===8){
    stem('Axis',.325,.349,.444,muted)
    rows.forEach((_,i)=>{
      const y=.346+i*.15
      const date=new Date(2026,month+i)
      const months=['en','fr'].map(l=>date.toLocaleString(l,{month:'long'}).toLocaleUpperCase(l))
      text('Month-'+i,months,.056,y-.012,.225,.058,29,accent,'right',{tracking:1})
      dot('Milestone-'+i,.325,y,.048,i===3?warm:accent)
      text('Task-'+i,copy[i],.38,y-.025,.55,.105,47,ink,'left',{face:'Fraunces',bold:false})
      if(i<3)line('Divider-'+i,.38,y+.068,.55,muted)
    })
  }
  line('Footer-rule',.063,.913,.874,muted)
  const notes=[[],['Two generations','Deux générations'],['One decision, two outcomes','Une décision, deux issues'],
    ['Three teams','Trois équipes'],['Four branches','Quatre branches'],['Six ideas','Six idées'],
    ['Six tasks','Six tâches'],['Four weeks','Quatre semaines'],['Four months','Quatre mois'],
    ['Internal and external factors','Facteurs internes et externes']]
  text('Scope',notes[mode],.061,.937,.83,.041,25,accent,'left',{bold:false})
  box('Registration',.905,.939,.031,.015,accent)
  fitArtwork(page,'portrait',limits)
  return doc
}
