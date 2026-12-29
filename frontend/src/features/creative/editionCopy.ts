import type { Pair } from './ideaTopics'
import { neutral, type Brand } from '../brand/brand'

export type Spread = {title:Pair; body:Pair}
export type Story = {brand:Brand; label:Pair; pages:Spread[]}
const sheet=(a:string,b:string,c:string,d:string):Spread=>({title:[a,b],body:[c,d]})
function story(name:string,ink:string,paper:string,accent:string,label:Pair,...pages:Spread[]):Story {
  return {brand:{...neutral,name,ink,paper,accent},label,pages}
}

// The same arrangements also receive the creator's text in Design ideas.
export const stories={
  signal:story('Signal Stripe','#27134D','#FFF9F2','#E2F62A',['PITCH CLUB','CLUB PITCH'],
    sheet('Make your\npitch stick.','Un pitch qui\nreste en tête.','Three ways to make your idea easier to remember.','Trois façons de rendre votre idée inoubliable.'),
    sheet('Start with a\nreal moment.','Partez du\nvécu.','“Every Friday, Afi spends two hours copying orders.” Now your listener can picture the problem.','« Chaque vendredi, Afi passe deux heures à recopier les commandes. » On imagine tout de suite le problème.'),
    sheet('Show one\nchange.','Montrez un\nchangement.','Put the old order form beside the new one. Let people see which steps Afi can skip.','Placez les deux bons de commande côte à côte. Montrez les étapes qu’Afi peut désormais éviter.'),
    sheet('Ask for a\nsmall yes.','Proposez\nun essai.','“Can we try this with five orders on Friday?” Give the other person a clear decision to make.','« On essaie vendredi avec cinq commandes ? » Donnez à votre interlocuteur une décision claire à prendre.'),
    sheet('Your turn.','À vous.','Who is the first person in your story?','Qui apparaît en premier dans votre récit ?')),
  lilac:story('Lilac Arc','#3D337A','#FFFEFB','#DCD3FC',['THE READING ROOM','LE CLUB DE LECTURE'],
    sheet('Read more\ntogether.','Lisons\nensemble.','A three-question ritual for the end of a story.','Trois questions à poser à la fin d’une histoire.'),
    sheet('What stayed\nwith you?','Que retiens-tu\nde l’histoire ?','Take turns describing one scene. Open the book again and compare the details you noticed.','Décrivez à tour de rôle une scène du livre. Rouvrez-le pour comparer les détails que vous avez remarqués.'),
    sheet('Whose side\nare you on?','De quel côté\nes-tu ?','Pick a character to defend. Find a line of dialogue that explains their choice.','Choisissez un personnage à défendre. Trouvez une réplique qui explique son choix.'),
    sheet('What might\nhappen next?','Et la suite ?','Imagine the first sentence of a new chapter. Write both versions on the same bookmark.','Imaginez la première phrase du prochain chapitre. Notez vos deux versions sur le même marque-page.'),
    sheet('One more\nchapter?','Encore un\nchapitre ?','Let the youngest reader choose the next book.','Laissez le plus jeune choisir le prochain livre.')),
  ledger:story('Garden Grid','#0B402B','#FAF7EA','#65DF55',['GROW NOTES','CARNET VERT'],
    sheet('A garden\nin one pot.','Un jardin\nen pot.','Grow a little basil on a sunny windowsill.','Un peu de basilic sur un rebord de fenêtre ensoleillé.'),
    sheet('Start with\na sunny spot.','Trouvez\nle soleil.','Watch where the morning light falls. Put a pot with drainage holes on a saucer there.','Observez où tombe la lumière du matin. Posez-y un pot percé sur une soucoupe.'),
    sheet('A note on\nwatering.','Côté\narrosage.','Touch the soil first. If the surface feels dry, water gently and let the excess drain away.','Touchez d’abord la terre. Si la surface est sèche, arrosez doucement et laissez l’excédent s’écouler.'),
    sheet('A weekly\ncheck-in.','Chaque\nsemaine.','Look for new leaves.\nTurn the pot a little.\nEmpty the saucer.','Repérez les nouvelles feuilles.\nTournez un peu le pot.\nVidez la soucoupe.'),
    sheet('Ready to\nharvest?','Prêt pour\nla récolte ?','Pinch a few leaves and add them to lunch.','Cueillez quelques feuilles pour le déjeuner.')),
  citrus:story('Citrus Studio','#192C24','#FFFEFA','#C0DC3F',['CITRUS  /  LANGUAGE CLUB','CITRUS  /  CLUB DE LANGUES'],
    sheet('English\nover coffee.','Un café\nen anglais.','Bring one story. Leave with a new phrase.','Venez avec une histoire. Repartez avec une expression.'),
    sheet('Come in\npairs.','Venez\nà deux.','Tell a partner about your week. Switch after five minutes and ask one follow-up question.','Racontez votre semaine. Après cinq minutes, échangez les rôles et posez une question.'),
    sheet('Take a\nseat.','Prenez\nplace.','Saturday at 10 am\nStudio café, Lomé','Samedi à 10 h\nCafé du studio, Lomé')),
  current:story('Night Current','#16193F','#FFF9F4','#F47BCB',['NIGHT RADIO','RADIO DE NUIT'],
    sheet('FIND YOUR\nPODCAST\nVOICE.','TROUVEZ\nVOTRE VOIX.','Three exercises before you press record.','Trois exercices avant d’enregistrer.'),
    sheet('Picture one listener.','Pensez à une personne.','Imagine a friend on the other side of the microphone. Tell them why you chose this story today.','Imaginez un ami derrière le micro. Dites-lui pourquoi vous avez choisi cette histoire aujourd’hui.'),
    sheet('Read it out loud.','Lisez à voix haute.','Mark where you naturally take a breath. Break long sentences there and record the opening again.','Marquez les pauses que vous faites pour respirer. Coupez les phrases à ces endroits, puis reprenez le début.'),
    sheet('Leave a little space.','Laissez un silence.','After the most important line, count to two before you continue. Listen back with headphones.','Après la phrase clé, comptez jusqu’à deux avant de continuer. Réécoutez le passage au casque.'),
    sheet('You’re on air.','À vous l’antenne.','Record a 30-second introduction. Send it to the friend you had in mind.','Enregistrez trente secondes d’introduction. Envoyez-les à la personne que vous imaginiez.')),
  atlas:story('Fieldwork Atlas','#103C49','#F7EFDB','#FF7442',['FIELDWORK  /  LOMÉ','SUR LE TERRAIN  /  LOMÉ'],
    sheet('One street,\nthree frames.','Une rue,\ntrois photos.','A short photo walk with the camera in your pocket.','Une balade photo avec l’appareil que vous avez en poche.'),
    sheet('Set the scene.','Posez le décor.','Stand back. Fit the rooftops and the line of the pavement into a single frame.','Reculez. Cadrez ensemble les toits et la ligne du trottoir.'),
    sheet('Find a rhythm.','Suivez le rythme.','Look for something that repeats. Try shop shutters, painted doors or the shadows of trees.','Cherchez un motif qui se répète. Essayez les volets, les portes peintes ou les ombres des arbres.'),
    sheet('Get close.','Approchez.','Fill the frame with a single texture, like peeling paint or a line of hand-cut letters.','Remplissez le cadre d’une texture, comme de la peinture écaillée ou des lettres gravées à la main.'),
    sheet('Make a triptych.','Créez un triptyque.','Place the three images side by side. Which order tells the clearest story?','Placez les trois photos côte à côte. Quel ordre raconte le mieux votre histoire ?')),
  dusk:story('Dusk Sessions','#291828','#FFF4DF','#FF8B62',['DUSK SESSIONS','CONCERTS DU SOIR'],
    sheet('After\nsunset.','Après le\ncouchant.','Three live sets in the courtyard.','Trois concerts dans la cour.'),
    sheet('Salt & Strings','Sel & Cordes','A single guitar and a pair of voices open the evening.','Une guitare et deux voix ouvrent la soirée.'),
    sheet('Paper Moon Trio','Trio Lune de papier','Piano, brushes and bass take the stage as the light fades.','Piano, balais et contrebasse entrent en scène à la tombée du jour.'),
    sheet('The Harbour Brass','Cuivres du port','Make room for the horns. The last set is for dancing.','Place aux cuivres. Le dernier concert vous invite à danser.'),
    sheet('See you there.','À bientôt.','Friday  /  6 pm\nThe Courtyard, Lomé','Vendredi  /  18 h\nLa Cour, Lomé')),
} satisfies Record<string,Story>
