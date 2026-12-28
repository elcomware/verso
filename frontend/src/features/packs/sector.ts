import { blankPage, createProject, type Locale, type Project, type Format } from '../projects/model'
import type { Layer } from '../layers/layers'
import { diagram } from '../catalog/diagrams'
import { fitArtwork } from '../catalog/artFit'
import { type Collection } from '../catalog/guidedProjects'
import { packFrench } from './packFrench'

type Section = {
  image: string
  colours: [string,string,string,string]
  diagram: [number,string,string]
  alt: [string,string]
}
// Independently editable sector diagrams. The first phrase is the heading.
// Restrict copy to the named slots, preserving the bilingual editor fields.
export const sections:Record<string,Section> = {
  'Hotel essentials': {
    image:'hotel',colours:['#0B3937','#FBF3DE','#A34029','#DDB668'],
    diagram:[3,'Guest services|Duty manager|Reception|Rooms|Dining','Accueil hôtelier|Responsable|Réception|Chambres|Cuisine'],
    alt:['Breakfast on a hotel terrace overlooking the water.','Petit déjeuner sur la terrasse d’un hôtel face à la mer.'],
  },
  'Studio collection': {
    image:'commerce',colours:['#482922','#F8EEE1','#963B26','#E9A071'],
    diagram:[2,'Order dispatch|Check the delivery address|Correct?|Ask the buyer|Pack and dispatch','Expédition|Vérifier l’adresse|Valide ?|Écrire au client|Expédier le colis'],
    alt:['A maker packs a porcelain cup for delivery.','Une artisane emballe une tasse pour la livraison.'],
  },
  'Campus life': {
    image:'school',colours:['#102E50','#ECF2F0','#275A85','#F4B358'],
    diagram:[8,'Admissions|Open applications|Arrange visits|Meet families|Confirm places','Inscriptions|Ouvrir les candidatures|Organiser les visites|Recevoir les familles|Confirmer les places'],
    alt:['Two students assemble a model of a building in a bright workshop.','Deux étudiants assemblent une maquette dans un atelier lumineux.'],
  },
  'Field to table': {
    image:'restaurant',colours:['#3E2F20','#FAF2DD','#8A3D19','#EBA55A'],
    diagram:[4,'Lunch service|Kitchen|Fresh fish|Market herbs|Citrus|Plantain','Le déjeuner|Cuisine|Poisson|Herbes|Agrumes|Plantain'],
    alt:['A chef presents grilled fish with lemon and plantain.','Un chef présente du poisson grillé au citron et au plantain.'],
  },
  'The ritual': {
    image:'skincare',colours:['#253A2A','#F2F0E1','#546238','#C7CD81'],
    diagram:[5,'Refill counter|Return bottles|Show the refill|Offer two sizes|Check the seal|Collect feedback|Track returns','Bar à recharges|Rapporter les flacons|Montrer le geste|Proposer deux tailles|Vérifier le bouchon|Écouter les clients|Suivre les retours'],
    alt:['A green pump bottle, a little oil and a flower in filtered sunlight.','Un flacon vert, de l’huile et une fleur sous une lumière tamisée.'],
  },
  'Inside the studio': {
    image:'craft',colours:['#4A2B24','#F7EAD7','#944126','#E7A688'],
    diagram:[7,'Making a bowl|Form the clay|Let it dry|First firing|Glaze and fire','Créer un bol|Tourner|Laisser sécher|Cuire une fois|Émailler et cuire'],
    alt:['A potter shapes wet clay on a wheel.','Un potier façonne l’argile humide sur un tour.'],
  },
  'Field report': {
    image:'ngo',colours:['#123C35','#F1F1DA','#416222','#C5D57A'],
    diagram:[3,'Garden project|Community committee|Growers|Water team|Accounts','Le potager|Comité local|Culture|Irrigation|Comptes'],
    alt:['Two growers inspect a small irrigation line in a community garden.','Deux femmes vérifient un tuyau d’irrigation dans un potager collectif.'],
  },
  'Learning together': {
    image:'education',colours:['#173D51','#F5F0DB','#1A5968','#E5AD43'],
    diagram:[4,'Class discussion|Dialogue|Ask|Listen|Share|Reflect','En classe|Débat|Interroger|Écouter|Partager|Réfléchir'],
    alt:['Books, a puzzle and an open notebook on a classroom table.','Des livres, un jeu en bois et un cahier ouvert sur une table de classe.'],
  },
  'Open house': {
    image:'property',colours:['#383D33','#F7F1E4','#745135','#DCB884'],
    diagram:[2,'Property visits|Choose a viewing time|Free?|Offer another time|Send directions','Visite du bien|Choisir un créneau|Libre ?|Changer l’heure|Envoyer le plan'],
    alt:['A sunlit living room opens onto a planted courtyard.','Un salon baigné de soleil donne sur une cour arborée.'],
  },
  'Summit series': {
    image:'summit',colours:['#272047','#F6F1FD','#5F439D','#C9AFFA'],
    diagram:[6,'Forum checklist|Prepare badges|Book captions|Edit the programme|Brief the hosts|Confirm venue|Invite speakers','Le forum|Préparer les badges|Sous-titrer|Relire le programme|Former les hôtes|Réserver la salle|Lancer les invitations'],
    alt:['A speaker addresses a conference audience on a softly lit stage.','Une intervenante s’adresse au public depuis une scène éclairée.'],
  },
  'Trail journal': {
    image:'travel',colours:['#153A3D','#F4F0DA','#50642D','#C5CF67'],
    diagram:[8,'Walking season|Scout the trail|Meet local guides|Take reservations|Lead the first walk','Les randonnées|Repérer le sentier|Rencontrer les guides|Ouvrir les réservations|Guider le premier groupe'],
    alt:['A walker follows a ridge above distant mountains.','Une personne marche sur une crête face aux montagnes.'],
  },
  'Design practice': {
    image:'architecture',colours:['#242F33','#F2F1EA','#8C451C','#EEAA79'],
    diagram:[7,'Library project|Site survey|Sketches|Materials|Design review','La bibliothèque|Relevé|Esquisses|Matériaux|Revue du plan'],
    alt:['A shaded bench runs along a brick screen at a library.','Un banc longe un claustra en brique à l’ombre d’une bibliothèque.'],
  },
  'Product pulse': {
    image:'software',colours:['#11234D','#EBF5F9','#15567F','#62D8CE'],
    diagram:[2,'A weekly report|Review the source data|Ready?|Flag missing data|Share the report','Bilan de la semaine|Relire les données|Prêtes ?|Signaler les oublis|Diffuser le bilan'],
    alt:['Four translucent blue glass columns rise from a dark plinth.','Quatre colonnes de verre bleu se dressent sur un socle sombre.'],
  },
  'Sunday fellowship': {
    image:'faith',colours:['#372645','#FBF0DF','#78416A','#EAC184'],
    diagram:[3,'Sunday welcome|Host team|Welcome|Prayer|Lunch','Accueil du dimanche|Équipe de service|Accueil|Prière|Repas'],
    alt:['Morning sunlight falls across wooden pews and a simple cross.','La lumière du matin éclaire les bancs et une croix en bois.'],
  },
  'Business briefing': {
    image:'enterprise',colours:['#103643','#F7EEDC','#235E64','#F3B06D'],
    diagram:[9,'Workshop review|Skilled makers|Limited storage|New retailers|Timber costs','Bilan de l’atelier|Savoir-faire|Peu de place|Nouveaux revendeurs|Coût du bois'],
    alt:['A furniture maker stands at a workbench in her workshop.','Une fabricante de meubles se tient à son établi.'],
  },
}

export function sectorDiagram(pack:Collection,locale:Locale):Project{
  const [mode,en,fr]=sections[pack.name].diagram
  const [a,...rows]=en.split('|'),[b,...lines]=fr.split('|')
  const first=diagram(mode,a,rows,0,undefined,'en'),second=diagram(mode,b,lines,0,undefined,'fr')
  const page=first.pages[0], translated=second.pages[0]
  page.fr=translated.fr
  const other=new Map(translated.layers!.map(l=>[l.id,l]))
  for(const layer of page.layers!){
    const target=other.get(layer.id)
    if(!target || layer.kind!=='text')continue
    if(target.fr)layer.fr=target.fr
    if(layer.size&&target.size)layer.size=Math.min(layer.size,target.size)
  }
  return {...first,name:pack.name+' · '+(locale==='fr'?b:a),locale}
}

// Separate wide, banner and vertical layouts. Coordinates are relative to
// the page, so all elements remain editable in the regular Design inspector.
export function sectorGraphic(pack:Collection,format:Format,locale:Locale,dark:boolean,photo='',second=false):Project{
  const cfg=sections[pack.name],fr=packFrench[pack.name]
  const [deep,paper,accent,gold]=cfg.colours
  const ink=dark?paper:deep,highlight=dark?gold:accent
  const banner=format==='cover',wide=banner||format==='wide'||format==='landscape'
  const square=format==='square',tall=format==='story'||format==='pin'
  const page=blankPage()
  page.fill=dark?deep:paper
  const layers:Layer[]=[],limits:Record<string,number>={}
  page.layers=layers
  const box=(id:string,x:number,y:number,w:number,h:number,color:string,kind:Layer['kind']='box')=>{
    layers.push({id,name:id,kind,x,y,w,h,ink:color})
  }
  const text=(id:string,en:string,french:string,x:number,y:number,w:number,h:number,size:number,color=ink,options:Partial<Layer>={})=>{
    layers.push({id,kind:'text',name:id,x,y,w,h,size,ink:color,leading:1.09,face:'DM',en,fr:french,...options})
    limits[id]=h
  }
  const left=wide?.044:.064
  for(const lang of ['en','fr'] as const){
    const story = photo && photoStories[cfg.image]?.[lang]
    const title=story ? story[0] : photo?(lang==='en'?pack.title:fr.title):(lang==='en'?pack.guide:fr.guide)
    const caption=story ? story.join('\n\n') : [title,...(photo?(lang==='en'?pack.copy:fr.copy):lang==='en'?pack.steps.map(s=>s.label+' — '+s.detail):fr.steps.map(s=>s.join(' — ')))].join('\n')
    Object.assign(page[lang],{title,label:pack.brand.toUpperCase(),caption,alt:photo?(second?alternateAlt[cfg.image]:cfg.alt)[lang==='en'?0:1]:caption})
  }
  if(photo){
    const frame=wide?[.5,0,.5,1]:[.056,.055,.888,square?.51:.55]
    const [x,y,w,h]=frame
    layers.push({id:'photograph',kind:'image',name:'Photograph',x,y,w,h,photo})
    const start=wide?.125:square?.61:.65
    box('Accent',left,start,wide?.055:.08,banner?.016:.006,highlight)
    text('Imprint','','',left,start+(wide?.055:.023),wide?.404:.86,banner?.12:.045,banner?48:wide?32:30,highlight,{field:'label',tracking:2,bold:true})
    text('Title','','',left,start+(banner?.23:wide?.16:.09),wide?.419:.88,banner?.51:wide?.55:tall?.175:.22,banner?105:wide?84:104,ink,{field:'title',face:'Fraunces',tracking:-2})
  }else{
    const guide=wide?.285:square?.28:.243
    const n=pack.steps.length
    text('Imprint','','',left,wide?.065:.049,.84,banner?.094:.052,banner?46:wide?33:29,highlight,{field:'label',bold:true,tracking:2})
    text('Title','','',left,wide?(banner?.185:.15):.112,.9,banner?.195:wide?.225:guide-.12,banner?96:wide?80:85,ink,{field:'title',face:'Fraunces',tracking:-1})
    const y=wide?.43:guide+.04
    const cell=wide?(1-left*2)/n:(.96-y)/n
    for(let i=0;i<n;i++){
      const x=left+(wide?i*cell:0),top=y+(wide?0:i*cell)
      box('Rule-'+i,x,top,wide?cell-.016:1-left*2,banner?.006:wide?.004:.002,highlight)
      text('Number-'+i,String(i+1).padStart(2,'0'),String(i+1).padStart(2,'0'),x,top+(wide?.036:cell*.17),wide?.1:.13,wide?.104:cell*.58,banner?50:wide?39:49,highlight,{face:'Mono'})
      const tx=wide?x:x+.14, tw=wide?cell-.015:1-left*2-.145
      text('Step-'+i,pack.steps[i].label,fr.steps[i][0],tx,top+(wide?.17:cell*.14),tw,wide?.16:cell*.30,banner?54:wide?40:46,ink,{bold:true})
      text('Detail-'+i,pack.steps[i].detail,fr.steps[i][1],tx,top+(wide?.35:cell*.5),tw,wide?.177:cell*.412,banner?40:wide?32:34)
    }
  }
  fitArtwork(page,format,limits)
  return {...createProject(),format,locale,name:pack.name+' · '+page[locale].title,pages:[page]}
}

export const alternateAlt: Record<string,[string,string]>={
  school:['Two students work on a model bridge.','Deux étudiants réalisent la maquette d’un pont.'],
  ngo:['Volunteers plant a sapling in the mountains.','Des bénévoles plantent un jeune arbre en montagne.'],
  faith:['Daylight fills a timber chapel.','La lumière du jour éclaire une chapelle en bois.'],
  commerce:['A shopkeeper packs a blue cup.','Une commerçante emballe une tasse bleue.'],
  enterprise:['A furniture maker among wooden chairs.','Un artisan parmi des chaises en bois.'],
  education:['A lesson about wind in a rooftop garden.','Un cours sur le vent dans un jardin sur un toit.'],
  summit:['A speaker addresses a conference.','Une intervenante s’adresse au public lors d’une conférence.'],
  hotel:['A chalet bedroom looks out over snowy mountains.','Une chambre de chalet donne sur les montagnes enneigées.'],
  restaurant:['A chef finishes a plate of fresh pasta.','Un chef prépare un plat de pâtes fraîches.'],
  skincare:['Blue and white bottles on stone.','Des flacons bleus et blancs sur la pierre.'],
  craft:['A ceramicist stands beside her work.','Une céramiste présente ses créations.'],
  property:['A living room with a skyline view at dusk.','Un salon avec vue sur la ville au crépuscule.'],
  travel:['A canoe crosses a turquoise mountain lake.','Un canoë traverse un lac de montagne turquoise.'],
  architecture:['A walkway under curved concrete arches.','Une allée sous des arches en béton.'],
  software:['Two engineers share a laptop.','Deux ingénieurs travaillent sur un ordinateur portable.'],
}

// A product photograph can tell a different story from the original carousel.
const photoStories:Record<string, Record<Locale,[string,string]>>={
  commerce:{
    en:['Packed by hand.','A last look at the glaze, a sleeve of paper and a box that holds the cup still. Which colour would you choose?'],
    fr:['Emballée à la main.','Un dernier regard sur l’émail, une feuille de papier et une boîte qui maintient la tasse en place. Quelle couleur choisiriez-vous ?'],
  },
  hotel:{
    en:['A slower weekend.','Leave the morning open. Ask us about a quiet room with a view and a late breakfast.'],
    fr:['Un week-end au calme.','Gardez la matinée pour vous. Demandez une chambre avec vue et un petit déjeuner tardif.'],
  },
  restaurant:{
    en:['In season today.','The menu changes with the market. Ask the team what arrived this morning before you order.'],
    fr:['De saison, ce midi.','La carte évolue au fil du marché. Avant de commander, demandez à l’équipe ce qui est arrivé ce matin.'],
  },
}

// Use just two photos per guide. Text-only pages remain independent of the
// images so a reader can move through a long series without decoding repeats.
export function sectorSequence(pack:Collection, locale:Locale, first:string, second:string):Project {
  const fr=packFrench[pack.name]
  const cfg=sections[pack.name]
  const [deep,paper,accent,gold]=cfg.colours
  const retail=cfg.image==='commerce'
  const steps=retail?[
    ['Check the order','Match the glaze and quantity to the order.','Vérifier la commande','Comparez la couleur et la quantité au bon de commande.'],
    ['Protect the handle','Wrap the handle separately before you cover the cup.','Protéger l’anse','Entourez l’anse de papier avant d’emballer la tasse.'],
    ['Test the fit','Fill the gaps so the parcel stays still when lifted.','Caler la tasse','Comblez les vides pour que la tasse reste en place.'],
    ['Confirm dispatch','Send the buyer a tracking link and a contact for questions.','Confirmer l’envoi','Envoyez le lien de suivi et les coordonnées de la boutique.'],
  ]:pack.steps.map((s,i)=>[s.label,s.detail,...fr.steps[i]])
  const design=sectorGraphic(pack,'portrait',locale,true,second,true)
  const cover=design.pages[0]
  cover.en.title=retail?'How to pack ceramics':pack.guide
  cover.fr.title=retail?'Emballer la céramique':fr.guide
  for(const lang of ['en','fr'] as const){
    cover[lang].caption=[cover[lang].title,...steps.map((s,i)=>(i+1)+'. '+s[lang==='fr'?2:0])].join('\n')
  }
  fitArtwork(cover,'portrait',{Title:.22,Imprint:.045})
  design.name=pack.name+' · '+cover[locale].title
  steps.forEach(([heading,detail,titre,texte],i)=>{
    const page=blankPage()
    const dark=i===steps.length-1
    const withPhoto=i===1
    const ink=dark?paper:deep
    const mark=dark?gold:accent
    const num=String(i+1).padStart(2,'0')
    const layers:Layer[]=[]
    page.layers=layers
    page.fill=dark?deep:paper
    Object.assign(page.en,{title:heading,body:detail,label:pack.brand.toUpperCase(),caption:heading+'\n'+detail,alt:withPhoto?cfg.alt[0]:heading+' · '+detail})
    Object.assign(page.fr,{title:titre,body:texte,label:pack.brand.toUpperCase(),caption:titre+'\n'+texte,alt:withPhoto?cfg.alt[1]:titre+' · '+texte})
    const text=(id:string,y:number,size:number,options:Partial<Layer>)=>{
      layers.push({id,name:id,kind:'text',x:.07,y,w:.86,h:.13,ink,size,leading:1.08,face:'DM',...options})
    }
    text('Imprint',.06,30,{field:'label',ink:mark,bold:true,tracking:2})
    if(withPhoto){
      layers.push({id:'Workshop',kind:'image',name:'Photograph',x:.07,y:.14,w:.86,h:.33,photo:first})
    }else{
      text('Folio',.13,288,{face:'Fraunces',ink:mark,en:num,fr:num,h:.30})
      for(let j=0;j<steps.length;j++){
        layers.push({id:'Track-'+j,kind:'box',x:.071+j*.216,y:.447,w:.20,h:.008,ink:mark,opacity:j<=i?1:.18})
      }
    }
    text('Heading',.515,104,{face:'Fraunces',field:'title',h:.195,tracking:-1.3})
    text('Explanation',.739,45,{field:'body',h:.15,leading:1.21})
    text('Sequence',.914,28,{face:'Mono',ink:mark,en:num+' / 0'+steps.length,fr:num+' / 0'+steps.length})
    fitArtwork(page,'portrait',{Imprint:.06,Folio:.29,Heading:.194,Explanation:.15,Sequence:.05})
    design.pages.push(page)
  })
  return design
}
