import { blankPage, type Page, type Project, type Locale, type Copy } from '../../projects/model.ts'
import type { Layer, Field } from '../../layers/layers.ts'
import { defaults } from '../../animation/timing.ts'
import type { Lesson } from './lesson.ts'
export const topics={
  fractions:{en:'Fractions',fr:'Fractions',value:3,total:8},
  pendulum:{en:'Pendulum',fr:'Pendule',value:100,total:0},
  market:{en:'Price & demand',fr:'Prix et demande',value:4,total:10},
  tissue:{en:'Cells & tissues',fr:'Cellules et tissus',value:6,total:0},
}
export type Topic=keyof typeof topics
export const phases=['ask','show','check'] as const
export const phaseNames={ask:['Ask','Question'],show:['Explain','Explication'],check:['Check','Vérification']}
export function example(topic:Topic,step:Lesson['step']='show'):Lesson{
  const {value,total}=topics[topic]
  return {topic,step,value,total}
}
export type Words=Pick<Copy,'title'|'body'>
export function words({topic,step,value:n,total:d}:Lesson,locale:Locale):Words{
  const pair=(title:string,body:string,frTitle:string,frBody:string)=>
    locale==='fr'?{title:frTitle,body:frBody}:{title,body}
  switch(topic){
    case 'fractions':
      if(step==='ask')return pair('How much pizza?', 'What fraction of the pizza is marked?',
        'Quelle fraction de pizza ?', 'Quelle fraction de la pizza est indiquée ?')
      if(step==='show')return pair('Count the equal parts', 'The bottom number counts all the slices. The top one counts the marked slices.',
        'Comptons les parts', 'Le nombre du bas indique toutes les parts. Celui du haut compte les parts marquées.')
      return pair('What is left?', 'We chose '+n+(n===1?' slice':' slices')+' out of '+d+'. How many slices did we leave?',
        'Que reste-t-il ?', 'On a choisi '+n+(n===1?' part':' parts')+' sur '+d+'. Combien en reste-t-il ?')
    case 'pendulum':
      if(step==='ask')return pair('How long is one swing?', 'Choose one end of the swing. Count until the bob comes all the way back.',
        'Combien de temps ?', 'Pars d’une extrémité. Combien de temps met la boule pour revenir au départ ?')
      if(step==='show')return pair('There and back','In one full swing the bob passes through the middle twice and returns to its starting point.',
        'Un aller-retour','En une oscillation, la boule passe deux fois par le milieu et revient au départ.')
      return pair('Predict the next swing','Would a longer string make a small swing take more time or less? Try changing the length.',
        'À toi de prévoir','Avec un fil plus long, une petite oscillation dure-t-elle plus ou moins longtemps ? Essaie.')
    case 'market':
      if(step==='ask')return pair('A day at the market','In this example, how many oranges do buyers want at the marked price?',
        'Au marché','Dans cet exemple, combien d’oranges les clients veulent-ils acheter au prix indiqué ?')
      if(step==='show')return pair('Read the demand curve','Follow the price across to the line. Then look down to find the quantity buyers want.',
        'Lire la courbe de demande','Suis le prix jusqu’à la droite. Descends pour lire la quantité demandée.')
      return pair('Now change the price','In this example, what happens to the quantity demanded if the price rises by one?',
        'Modifions le prix','Dans cet exemple, comment varie la quantité demandée si le prix augmente d’une unité ?')
    case 'tissue':
      if(step==='ask')return pair('What makes a lining?','Look at the shapes. What do you notice about the way the cells fit together?',
        'Un revêtement vivant','Observe les formes. Comment les cellules se placent-elles les unes par rapport aux autres ?')
      if(step==='show')return pair('Cells work together','Closely packed cells form a sheet of tissue. A lining like this can help protect a surface.',
        'Des cellules réunies','Ces cellules serrées forment un tissu. Ce type de revêtement peut protéger une surface.')
      return pair('Find the pattern','Point to one cell. Now trace the whole layer. Which one is the tissue?',
        'Repère le tissu','Montre une cellule, puis suis toute la couche du doigt. Où est le tissu ?')
  }
}
export function lessonGroup(p:Project,index:number) {
  const here=p.pages[index].timing?.lesson
  if(!here)return []
  const start=index-phases.indexOf(here.step)
  const pages=p.pages.slice(Math.max(start,0),start+3)
  return start>=0&&pages.length===3&&pages.every((g,i)=>{
    const c=g.timing?.lesson
    return c?.topic===here.topic&&c.step===phases[i]&&c.value===here.value&&c.total===here.total
  })?pages:[p.pages[index]]
}
export function lessonPage(lesson:Lesson,lang:Locale,copy:Words,brand:Page['brand'],seconds:number,source?:Page):Page{
  const text=(field:Field,y:number,size:number,ink:string):Layer=>({
    id:field,kind:'text',field,name:({title:'Heading',body:'Explanation',label:'Topic',footer:'Question'})[field],
    w:.88,x:.06,y,align:'center',size,ink,leading:1.13,face:field==='title'?'Fraunces':'DM',
    bold:field!=='body',...(field==='body'?{entrance:'rise',entranceDuration:550,entranceDelay:240}:{})
  })
  const g=source??blankPage(brand)
  const set=(locale:Locale)=>{
    const start=g[locale]
    const content=locale===lang?copy:words(lesson,locale)
    if(source){
      const old=words(source.timing!.lesson!,locale)
      const edited=locale===lang?copy:{
        title:start.title===old.title?content.title:start.title,body:start.body===old.body?content.body:start.body}
      const alt=start.alt===start.title+' — '+start.body?edited.title+' — '+edited.body:start.alt
      return {...start,...edited,alt}
    }
    const label=topics[lesson.topic][locale].toUpperCase()+'    /    '+phaseNames[lesson.step][locale==='fr'?1:0].toUpperCase()
    return {...start,...content,label,alt:content.title+' — '+content.body}
  }
  return {...g,en:set('en'),fr:set('fr'),duration:source?source.duration:seconds,
    timing:{...(source?.timing??defaults),lesson},
    layers:source?source.layers:[
      text('label',.045,37,'#086954'),text('title',.101,88,'#123734'),text('body',.786,53,'#193D3A')
    ]}
}
