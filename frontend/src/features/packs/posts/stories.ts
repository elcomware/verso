import type { BuiltIn } from '../../typography/faces'
import type { Locale } from '../../projects/model'

// The last sentence belongs in the accompanying post. The first three strings
// are independently editable on the artboard and in the writing workspace.
type Copy = [headline:string, deck:string, section:string, caption:string]
type Feature = {
  photo:'cover'|'column'|'round'|'inset'|'plate'
  art:'top'|'bottom'|'centre'
  face:BuiltIn
  graphicFirst?:boolean
  second?:boolean
  dark?:boolean
} & Record<Locale, Copy>

export const stories: Record<string,Feature> = {
  hotel:{
    photo:'cover', art:'top', face:'Display',
    en:['The slow\nweekend','A room with a view. A morning with no plans.','The travel issue','Where would you linger over coffee? Tell us your favourite view and we’ll help you choose a room.'],
    fr:['Le temps\nde flâner','Une chambre avec vue. Une matinée sans programme.','Carnet de voyage','Quelle vue aimeriez-vous admirer en prenant votre café ? Décrivez-la et nous vous aiderons à choisir votre chambre.'],
  },
  commerce:{
    photo:'round', art:'bottom', face:'Fraunces', graphicFirst:true, second:true,
    en:['Made to\nbe held.','A cup for the coffee that goes cold while you talk.','The ceramics edit','Look at the curve of the handle and the space for your fingers. Which cup do you always reach for first?'],
    fr:['Au creux\ndes mains','Une tasse pour le café qui refroidit à force de bavarder.','Céramiques','Regardez la courbe de l’anse et la place pour les doigts. Quelle tasse choisissez-vous toujours en premier ?'],
  },
  school:{
    photo:'column', art:'top', face:'Narrow', second:true,
    en:['OPEN\nSTUDIOS','Meet the students building their first scale models.','Campus visits','Bring your questions about materials, deadlines and what belongs in a portfolio. Message us to arrange a visit.'],
    fr:['ATELIERS\nOUVERTS','Rencontrez les étudiants qui créent leurs premières maquettes.','Visites du campus','Posez vos questions sur les matériaux, les délais et le contenu du portfolio. Écrivez-nous pour organiser votre visite.'],
  },
  restaurant:{
    photo:'plate', art:'centre', face:'PlayfairDisplay',
    en:['At the\nmarket','Our lunch menu starts with what came in this morning.','Kitchen notes','Each morning the team compares the catch, the herbs and the produce before writing the menu. Ask us what’s on today.'],
    fr:['Retour\ndu marché','Le menu du midi suit les arrivages du matin.','En cuisine','Chaque matin, l’équipe choisit ses ingrédients avant de composer la carte. Demandez-nous le menu du jour.'],
  },
  skincare:{
    photo:'round', art:'top', face:'CormorantGaramond', second:true,
    en:['Refill\nrituals','Bring your empty bottle back to the counter.','Bottle care','Keep the pump with the bottle. Ask our team which formulas are available for a refill before your next visit.'],
    fr:['Un flacon,\nplusieurs vies','Rapportez votre flacon vide au comptoir.','Le geste beauté','Gardez la pompe avec le flacon. Avant votre prochaine visite, demandez-nous quelles formules sont disponibles en recharge.'],
  },
  craft:{
    photo:'inset', art:'bottom', face:'Fraunces',
    en:['Clay in\nmotion','Learn to centre your first bowl on the wheel.','Studio sessions','Start with a small ball of clay and see how a change of pressure shapes the rim. Write to us for the next beginner session.'],
    fr:['La terre\nen mouvement','Apprenez à centrer la terre pour tourner votre premier bol.','À l’atelier','Partez d’une boule de terre et observez comment la pression des doigts façonne le bord. Écrivez-nous pour connaître la prochaine séance d’initiation.'],
  },
  ngo:{
    photo:'column', art:'centre', face:'SpaceGrotesk', dark:true,
    en:['After the\nplanting','The work that keeps a community garden alive.','Community gardens','A garden needs people who can check the water, tend young plants and share what they learn. Which task could you take on?'],
    fr:['Après la\nplantation','Ces gestes qui font vivre un jardin partagé.','Sur le terrain','Il faut vérifier l’eau, veiller sur les jeunes plants et transmettre ses connaissances. Quelle tâche pourriez-vous prendre en charge ?'],
  },
  education:{
    photo:'inset', art:'top', face:'DM', graphicFirst:true, second:true,
    en:['Can you\nsee wind?','Try a ten-minute lesson with a strip of paper.','Classroom ideas','Hold a paper strip outside. Turn it a quarter turn. Ask which way the wind is blowing and what evidence the class can see.'],
    fr:['Peut-on voir\nle vent ?','Une bande de papier et dix minutes de découverte.','Idées de classe','Dehors, tenez une bande de papier et tournez-la d’un quart de tour. Demandez aux élèves dans quel sens souffle le vent et comment ils le savent.'],
  },
  property:{
    photo:'plate', art:'bottom', face:'Display',
    en:['Living\nwith light','How the same room changes from dawn to dusk.','Home visits','Before choosing a home, ask to see it at two different times. Where does the light fall when you sit down to read?'],
    fr:['Habiter la\nlumière','Une même pièce, du matin au soir.','Visite privée','Avant de choisir votre logement, demandez deux visites à des heures différentes. Où tombe la lumière quand vous vous installez pour lire ?'],
  },
  summit:{
    photo:'column', art:'top', face:'Narrow', graphicFirst:true, dark:true,
    en:['TAKE\nTHE MIC','What’s the one question you want the panel to answer?','Panel questions','Tell us what you would ask the speakers and why it matters to you. Add your question in the comments.'],
    fr:['À VOUS\nLA PAROLE','Quelle question aimeriez-vous poser aux intervenants ?','Forum ouvert','Dites-nous ce que vous aimeriez demander aux intervenants et pourquoi cela vous tient à cœur. Posez votre question en commentaire.'],
  },
  travel:{
    photo:'cover', art:'centre', face:'Fraunces', second:true,
    en:['The quiet\nroute','A field guide to listening on the trail.','Field journal','Stop for one minute on your next walk. Listen for the closest sound, then the most distant. What did you miss while you were moving?'],
    fr:['À pas\nfeutrés','Un guide pour écouter le paysage.','Carnet de voyage','Lors de votre prochaine balade, arrêtez-vous une minute. Écoutez le bruit le plus proche, puis le plus lointain. Qu’avez-vous découvert ?'],
  },
  architecture:{
    photo:'plate', art:'top', face:'Manrope', second:true,
    en:['In the\nshade','How a covered walkway becomes a place to pause.','Design studies','Follow the edge of the shade. Where do people stop, wait for a friend or open a book? Those moments shape our plans.'],
    fr:['À l’abri\ndu soleil','Quand un passage couvert devient un lieu de rencontre.','Études de projet','Suivez la ligne d’ombre. Où s’arrête-t-on pour attendre un ami ou ouvrir un livre ? Ces moments orientent nos plans.'],
  },
  software:{
    photo:'inset', art:'bottom', face:'SpaceGrotesk', dark:true,
    en:['Behind\nthe spike','Three checks before you share that chart.','Data practice','Check the date range. Look for gaps in collection. Compare the same days of the week. What still needs explaining?'],
    fr:['Derrière\nle pic','Trois vérifications avant de partager un graphique.','Données','Vérifiez les dates. Repérez les données manquantes. Comparez les mêmes jours de la semaine. Que reste-t-il à expliquer ?'],
  },
  faith:{
    photo:'cover', art:'centre', face:'CormorantGaramond', graphicFirst:true,
    en:['A place\nfor you','Join us for worship and stay for Sunday lunch.','Sundays together','Visiting for the first time? Our hosts can show you around and introduce you to someone to sit with.'],
    fr:['Une place\npour vous','Après le culte, partageons le repas du dimanche.','Dimanche ensemble','Vous venez pour la première fois ? Notre équipe vous fera visiter les lieux et vous présentera une personne avec qui vous installer.'],
  },
  enterprise:{
    photo:'column', art:'top', face:'Narrow', second:true,
    en:['THE COST\nOF A CHAIR','What goes into a price beyond the timber?','Workshop economics','Sketches, joints, sanding and a final check all take time. Which part of the process would you like to see up close?'],
    fr:['LE PRIX\nD’UNE CHAISE','Au-delà du bois, que paie-t-on vraiment ?','Vie de l’atelier','Dessin, assemblage, ponçage et contrôle final prennent du temps. Quelle étape aimeriez-vous voir de près ?'],
  },
}
