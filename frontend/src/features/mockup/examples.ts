import { blankContent } from '../creation/blankContent.ts'
import { blankPage, formatInfo, type Locale, type Page, type Project } from '../projects/model.ts'
import type { Layer } from '../layers/layers.ts'
import { mockupPresets, newMockup, type Frame } from './model.ts'

/** Original examples are built only from native, editable text and shapes.
 * Each selection receives a fresh project and page IDs, with links remapped
 * within that copy. The gallery renders the same model, never a screenshot. */
export const mockupExamples = [
  {kind:'website',title:'Lumen Workshop',fr:'Lumen Atelier',description:'Studio website · scaled homepage and reflowing details',descriptionFr:'Site vitrine · accueil proportionnel et détails adaptatifs'},
  {kind:'mobile',title:'Field Journal',fr:'Carnet de terrain',description:'Mobile app · linked journal screens',descriptionFr:'Application mobile · écrans du carnet reliés'},
  {kind:'desktop',title:'Project Desk',fr:'Bureau projets',description:'Desktop app · dashboard and project detail',descriptionFr:'Application de bureau · tableau et détail'},
] as const
export type MockupExampleKind=typeof mockupExamples[number]['kind']
type Words=readonly [string,string]
type Rect=readonly [number,number,number,number]
type Painter={
  text:(key:string,words:Words,rect:Rect,px:number,ink:string,options?:Partial<Layer>)=>void
  box:(key:string,rect:Rect,ink:string,radius?:number)=>void
  disc:(key:string,rect:Rect,ink:string)=>void
}
const paper='#FAF7EE',ink='#223833',green='#164C42',sage='#DCE8D8',ochre='#D8AF6A',white='#FFFFFF'
function frame(kind:MockupExampleKind, page:Page, name:Words, locale:Locale, background:string, layout:Frame['layout'], draw:(p:Painter)=>void):Page{
  const [W,H]=formatInfo(mockupPresets[kind][0])
  const factor=(W/1080)*Math.min(1,(H*1080/W)/1000)
  const layers:Layer[]=[]
  const geometry=([x,y,w,h]:Rect)=>({x:x/W,y:y/H,w:w/W,h:h/H})
  draw({
    text:(key,[en,fr],rect,px,colour,options={})=>layers.push({
      id:key,name:locale==='fr'?fr.slice(0,60):en.slice(0,60),kind:'text',en,fr,...geometry(rect),
      size:Math.round(px/factor*100)/100,ink:colour,face:'Inter',bold:false,leading:1.2,
      interaction:{role:'paragraph'},...options,
    }),
    box:(key,rect,colour,radius=0)=>layers.push({
      id:key,name:key,kind:'box',...geometry(rect),ink:colour,cornerRadius:radius,
      interaction:{role:'decorative'},
    }),
    disc:(key,rect,colour)=>layers.push({
      id:key,name:key,kind:'ellipse',...geometry(rect),ink:colour,interaction:{role:'decorative'},
    }),
  })
  return {...page,fill:background,frame:{name:name[locale==='fr'?1:0],layout,gap:24},layers}
}
const h=(face:Layer['face']='Inter'):Partial<Layer>=>({bold:true,face,interaction:{role:'heading'}})
const nav=(target:string):Partial<Layer>=>({bold:true,interaction:{target,hover:'lift'}})

export function createMockupExample(kind:MockupExampleKind,locale:Locale):Project {
  const meta=mockupExamples.find(e=>e.kind===kind)!
  const doc=newMockup(blankContent('posters',locale,2),kind)
  const [a,b]=[doc.pages[0],blankPage()]
  let pages:Page[]
  if(kind==='website'){
    pages=[
      frame(kind,a,['Workshop home','Accueil de l’atelier'],locale,paper,'free',p=>{
        p.text('brand',['LUMEN / WORKSHOP','LUMEN / ATELIER'],[66,48,440,42],23,green,h())
        p.text('nav',['Explore the studio ↗','Découvrir l’atelier ↗'],[1014,50,350,44],19,green,nav(b.id))
        p.box('separator',[66,113,1308,2],'#C7D1BA')
        p.text('kicker',['INDEPENDENT DESIGN STUDIO','ATELIER DE DESIGN INDÉPENDANT'],[66,180,646,35],18,green,{bold:true})
        p.text('headline',['Make room for\nbetter ideas.','Faire place aux\nbelles idées.'],[66,242,660,200],61,ink,h('PlayfairDisplay'))
        p.text('body',['A quiet place to make thoughtful\nthings, from first sketch to final detail.','Un espace calme pour créer,\ndu premier croquis au détail final.'],[66,464,660,106],26,ink)
        p.box('cta-bg',[66,610,345,65],green,8)
        p.text('cta',['Explore our approach →','Découvrir notre approche →'],[82,628,310,35],20,white,{...nav(b.id),align:'center'})
        p.box('hero',[775,170,599,565],green,16)
        p.disc('circle',[866,227,410,410],sage)
        p.box('design-block',[904,358,332,292],ochre,10)
        p.disc('design-dot',[1006,275,122,122],paper)
        p.box('design-line',[826,668,493,2],paper)
        p.text('hero-note',['FORM / SPACE / PURPOSE','FORME / ESPACE / SENS'],[827,684,510,29],18,paper,{bold:true,align:'center'})
        p.box('bottom-rule',[66,793,1308,2],'#C7D1BA')
        p.text('footer',['01 / A DESIGN WORKSHOP','01 / UN ATELIER DE DESIGN'],[66,824,650,30],18,green,{bold:true})
      }),
      frame(kind,b,['Our approach','Notre approche'],locale,paper,'stack',p=>{
        p.text('back',['← Workshop home','← Accueil de l’atelier'],[72,58,520,44],22,green,nav(a.id))
        p.text('eyebrow',['THE WORKSHOP / METHOD','L’ATELIER / MÉTHODE'],[72,161,700,38],19,green,{bold:true})
        p.text('headline',['Small steps.\nThoughtful work.','De petits pas.\nUn travail réfléchi.'],[72,223,1150,158],58,ink,h('PlayfairDisplay'))
        p.text('intro',['We bring clarity to a brief before building anything.','Nous clarifions le sujet avant de commencer à créer.'],[72,409,1000,72],26,ink)
        p.text('discover',['01    Discover what matters','01    Découvrir ce qui compte'],[72,522,1000,50],25,green,h())
        p.text('develop',['02    Develop a useful concept','02    Développer un concept utile'],[72,593,1000,50],25,green,h())
        p.text('deliver',['03    Refine and deliver','03    Affiner et livrer'],[72,664,1000,50],25,green,h())
      }),
    ]
  }else if(kind==='mobile'){
    pages=[
      frame(kind,a,['Journal today','Carnet aujourd’hui'],locale,paper,'free',p=>{
        p.text('brand',['FIELD / JOURNAL','CARNET / TERRAIN'],[22,29,345,22],12,green,{bold:true})
        p.text('heading',['Good morning.','Bonjour.'],[22,82,346,66],34,ink,h('PlayfairDisplay'))
        p.text('intro',['A little space to notice.','Un espace pour observer.'],[22,149,346,35],15,green)
        p.box('feature-card',[22,210,346,273],green,12)
        p.disc('illustration',[142,227,105,105],sage)
        p.box('book',[122,272,125,78],ochre,6)
        p.text('feature-label',['TODAY’S SPARK','L’IDÉE DU JOUR'],[39,379,310,24],12,paper,{bold:true})
        p.text('feature',['Collect a small moment.','Noter un petit moment.'],[39,410,305,48],23,paper,h())
        p.text('section',['Your collection','Votre collection'],[22,525,346,35],22,ink,h())
        p.box('collection-card',[22,581,346,88],sage,8)
        p.text('collection',['Three things to observe →','Trois choses à observer →'],[38,608,310,40],17,green,nav(b.id))
        p.box('nav-rule',[22,748,346,2],'#C7D1BA')
        p.text('footer',['Today     ·     Collection →','Aujourd’hui     ·     Collection →'],[22,771,346,44],15,green,{...nav(b.id),align:'center'})
      }),
      frame(kind,b,['Collection','Collection'],locale,paper,'free',p=>{
        p.text('back',['← Today','← Aujourd’hui'],[22,32,346,44],16,green,nav(a.id))
        p.text('heading',['Collection','Collection'],[22,104,346,62],32,ink,h('PlayfairDisplay'))
        p.text('intro',['Three small observations','Trois petites observations'],[22,174,346,40],15,green)
        ;([['01','Light through leaves','La lumière des feuilles'],['02','Colour in the street','La couleur dans la rue'],['03','A quiet detail','Un détail discret']] as const).forEach(([n,en,fr],i)=>{
          const y=247+145*i
          p.box('row-'+n,[22,y,346,121],i%2===0?sage:'#EDE3D2',10)
          p.text('number-'+n,[n,n],[38,y+19,56,48],23,green,h())
          p.text('entry-'+n,[en,fr],[102,y+31,245,70],19,ink,h())
        })
        p.text('footer',['← Return to Today','← Retour à aujourd’hui'],[22,765,346,46],16,green,{...nav(a.id),align:'center'})
      }),
    ]
  }else{
    pages=[
      frame(kind,a,['Project dashboard','Tableau de projets'],locale,'#EEF0EC','free',p=>{
        p.box('sidebar',[0,0,244,800],green)
        p.text('brand',['PROJECT / DESK','BUREAU / PROJETS'],[25,39,196,54],19,white,h())
        p.text('section-menu',['Overview','Vue d’ensemble'],[25,144,196,42],17,white,{bold:true})
        p.text('nav',['Project detail →','Détail du projet →'],[25,206,196,46],17,paper,nav(b.id))
        p.text('sidebar-footer',['DEMO WORKSPACE','ESPACE DE DÉMO'],[25,740,196,36],12,paper)
        p.text('kicker',['YOUR WORKSPACE / OVERVIEW','VOTRE ESPACE / VUE D’ENSEMBLE'],[284,37,930,35],14,green,{bold:true})
        p.text('headline',['Projects at a glance','Les projets en un coup d’œil'],[284,89,930,66],41,ink,h())
        const cards=[['03','Active projects','Projets actifs'],['02','In review','En révision'],['01','Ready to start','À démarrer']] as const
        cards.forEach(([n,en,fr],i)=>{
          const x=284+i*316
          p.box('metric-card-'+i,[x,183,296,129],white,10)
          p.text('metric-'+i,[n,n],[x+20,196,256,56],39,green,h())
          p.text('metric-label-'+i,[en,fr],[x+20,259,256,44],17,ink)
        })
        p.box('project-table',[284,351,928,377],white,12)
        p.text('table-title',['Project list','Liste des projets'],[310,377,876,43],25,ink,h())
        ;([['Workshop identity','Identité de l’atelier'],['Editorial guide','Guide éditorial'],['Design system','Système de design']] as const).forEach(([en,fr],i)=>{
          const y=447+i*79
          p.box('line-'+i,[309,y-12,877,2],'#DFE5DF')
          p.text('project-'+i,[en,fr],[310,y+8,480,46],20,ink,i===0?nav(b.id):{})
          p.text('status-'+i,i===0?['Open detail →','Ouvrir le détail →']:i===1?['In review','En révision']:['Planned','Planifié'],[833,y+8,338,42],17,green,i===0?{...nav(b.id),align:'right'}:{align:'right'})
        })
      }),
      frame(kind,b,['Workshop identity','Identité de l’atelier'],locale,'#EEF0EC','free',p=>{
        p.box('sidebar',[0,0,244,800],green)
        p.text('brand',['PROJECT / DESK','BUREAU / PROJETS'],[25,39,196,54],19,white,h())
        p.text('back',['← Overview','← Vue d’ensemble'],[25,144,196,52],17,white,nav(a.id))
        p.text('kicker',['PROJECT / DETAILS','PROJET / DÉTAILS'],[284,40,930,32],14,green,{bold:true})
        p.text('headline',['Workshop identity','Identité de l’atelier'],[284,96,930,70],42,ink,h())
        p.box('summary',[284,189,928,155],white,12)
        p.text('brief',['Sample project brief','Exemple de cahier des charges'],[310,214,876,50],24,green,h())
        p.text('brief-body',['Develop a clear visual language for a thoughtful workshop.','Créer un langage visuel clair pour un atelier réfléchi.'],[310,274,876,50],19,ink)
        p.box('timeline',[284,382,928,340],white,12)
        p.text('timeline-title',['Milestones','Jalons'],[310,410,876,50],24,ink,h())
        ;([['01   Explore','01   Explorer'],['02   Sketch','02   Esquisser'],['03   Refine','03   Affiner']] as const).forEach(([en,fr],i)=>{
          p.box('milestone-bg-'+i,[310,485+i*72,876,58],i===0?sage:paper,8)
          p.text('milestone-'+i,[en,fr],[328,500+i*72,820,42],19,green,{bold:i===0})
        })
      }),
    ]
  }
  return {...doc,name:locale==='fr'?meta.fr:meta.title,pages,mockup:{preset:kind,start:pages[0].id}}
}
