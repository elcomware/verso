import { guides } from '../packs/carousels/guides.ts'

type Lines = [en:string,fr:string]
type Story = [scene:number,lead:Lines,steps:[Lines,Lines,Lines,Lines],titles?:[Lines,Lines,Lines,Lines,Lines]]

// Keep one concrete example in view for each step. Longer instructions
// and sample dialogue go in the captions, outside the artwork.
const series:Record<string, Story> = {
  'Campus life':[206,['Four questions for your next open day.','Quatre questions pour la journée portes ouvertes.'],
    [
      ['Which project would you love to try?','Quel projet aimeriez-vous réaliser ?'],
      ['Can you see a piece of work in progress?','Peut-on voir un projet en cours ?'],
      ['“What did you change after feedback?”','« Qu’avez-vous modifié après les retours ? »'],
      ['Write down one thing you still want to know.','Notez une question à poser après la visite.'],
    ],[
      ['Your campus visit in four stops','Le campus en quatre étapes'],
      ['Pick one course','Choisissez un cours'], ['Step into a studio','Visitez un atelier'],
      ['Ask a student','Parlez à un étudiant'], ['Choose a next step','Préparez la suite'],
    ]],
  'Product pulse':[211,['Four questions to ask before you add a chart.','Quatre questions à poser avant de tracer une courbe.'],
    [
      ['Pick the action first. Which late orders need a call today?','Commencez par l’action. Quels clients faut-il appeler ce matin ?'],
      ['Count orders past their promised date. Exclude cancelled orders.','Comptez les commandes en retard. Excluez les annulations.'],
      ['Compare Monday with another Monday at the same time of day.','Comparez deux lundis à la même heure.'],
      ['Hand it to a colleague. Ask which customer they would call first.','Montrez le tableau à un collègue. Quel client appellerait-il en premier ?'],
    ],[
      ['Build a useful dashboard','Un tableau de bord utile'],
      ['What will we decide?','Quelle décision prendre ?'], ['What will we count?','Que faut-il compter ?'],
      ['Is the match fair?','Peut-on comparer ?'], ['Can a reader use it?','Le test du lecteur'],
    ]],
  'Field report':[208,['From a sunny corner to a shared harvest.','D’un coin de soleil à la première récolte.'],[
    ['Find the sunny spots. How far is the nearest tap?','Repérez les coins ensoleillés. Où se trouve le robinet le plus proche ?'],
    ['Get permission for one plot. Pick a crop everyone wants to eat.','Demandez une parcelle. Choisissez ensemble une culture à partager.'],
    ['Give each volunteer a backup. Post the rota by the gate.','Prévoyez un remplaçant par bénévole. Affichez le planning à l’entrée.'],
    ['Share the crop. What will you plant together next season?','Partagez la récolte. Que planterez-vous la saison prochaine ?'],
  ]],
  'Business briefing':[211,['Follow one order from the first call to dispatch.','Suivez une commande du premier appel à l’expédition.'],[
    ['Bring a customer comment about a recent delivery.','Apportez un avis client sur une livraison récente.'],
    ['Where did that order spend the most time waiting?','Où la commande a-t-elle attendu le plus longtemps ?'],
    ['Change one handoff. Time the next five orders.','Modifiez un passage de relais. Chronométrez cinq commandes.'],
    ['Who will bring the results back, and on which day?','Qui présentera les résultats ? À quelle date ?'],
  ]],
  'Hotel essentials':[210,['Four details to settle before you travel.','Quatre détails à régler avant le départ.'],[
    ['Does your first night match the day your train arrives?','Votre première nuit tombe-t-elle le jour d’arrivée du train ?'],
    ['Arriving early? Ask where to leave your bags.','Vous arrivez tôt ? Demandez où déposer vos valises.'],
    ['Due in after dark? Check when reception closes.','Vous arrivez tard ? À quelle heure ferme la réception ?'],
    ['Save the entrance address and booking number on your phone.','Gardez l’adresse et le numéro de réservation sur votre téléphone.'],
  ]],
  'Studio collection':[209,['How one cup gets from kiln to customer.','Du four au colis, pas à pas.'],[
    ['Check the glaze and shape against the order.','Vérifiez la forme et l’émail sur le bon de commande.'],
    ['Pad the hollow of the handle before wrapping the cup.','Glissez du papier dans l’anse avant d’emballer la tasse.'],
    ['Tilt the box gently. Hear a knock? Add more padding.','Inclinez la boîte. Un bruit ? Ajoutez du papier de calage.'],
    ['Send the buyer a tracking link and a way to reach you.','Envoyez le lien de suivi et vos coordonnées.'],
  ]],
  'Field to table':[209,['Booking a table for eight? Start here.','Une table pour huit ? Voici comment réserver.'],[
    ['Who is coming? Include high chairs and room for wheelchairs.','Qui vient ? Prévoyez les chaises hautes et la place pour un fauteuil.'],
    ['Tell the chef about dietary needs before choosing shared dishes.','Précisez les contraintes alimentaires avant de choisir les plats à partager.'],
    ['“Could all eight of us sit together at seven or eight?”','« Auriez-vous une table pour huit à 19 h ou à 20 h ? »'],
    ['Share the time, map pin and booking name in one message.','Envoyez l’heure, le plan et le nom de réservation dans un seul message.'],
  ]],
  'The ritual':[208,['A quick check before you take your bottle back.','Avant de rapporter votre flacon.'],[
    ['Photograph the name, scent and volume while you can still read them.','Photographiez le nom, le parfum et la contenance tant qu’ils sont lisibles.'],
    ['Two bottles look alike. Do the formulas match?','Les flacons se ressemblent. Les formules aussi ?'],
    ['Can you bring this bottle back? Is the refill in stock?','Ce flacon est-il accepté ? La recharge est-elle disponible ?'],
    ['Follow the label. Keep the matching pump and cap.','Suivez les consignes. Gardez la pompe et son bouchon.'],
  ]],
  'Inside the studio':[209,['What happens at your first pottery class?','Comment se déroule le premier cours de poterie ?'],[
    ['Wide for salad or deep for soup? Sketch the curve.','Large pour une salade ou profond pour la soupe ? Tracez la courbe.'],
    ['With your tutor, centre the clay and lift the walls.','Avec votre professeur, centrez la terre puis remontez les parois.'],
    ['Take two fired samples into daylight. Which brings out the curve?','Observez deux essais cuits à la lumière du jour. Lequel révèle la courbe ?'],
    ['Confirm the pickup date. Bring a cloth to wrap the bowl.','Confirmez la date de retrait. Apportez un tissu pour envelopper le bol.'],
  ]],
  'Learning together':[206,['A classroom visit with one question in mind.','Une visite en classe autour d’une question.'],[
    ['Ask your colleague which moment to watch closely.','Quel moment votre collègue souhaite-t-il observer ?'],
    ['Write down one prompt and two pupil replies.','Notez une consigne et deux réponses d’élèves.'],
    ['Read one exchange together. What did each of you notice?','Relisez un échange ensemble. Qu’avez-vous remarqué ?'],
    ['Pick one adjustment. When will you listen again?','Testez un ajustement pour le prochain cours. Quand reviendrez-vous ?'],
  ]],
  'Open house':[206,['Bring a tape measure and a few questions.','Emportez un mètre et quelques questions.'],[
    ['Try an evening visit. Open a window and listen.','Revenez le soir. Ouvrez une fenêtre et écoutez.'],
    ['Walk to the kitchen. Where would you leave a wet coat?','Allez vers la cuisine. Où poseriez-vous un manteau mouillé ?'],
    ['Could your sofa turn from the landing into the hallway?','Votre canapé passera-t-il du palier au couloir ?'],
    ['What changed on this visit? Send the agent one question.','Que voyez-vous autrement ? Envoyez une question à l’agence.'],
  ]],
  'Summit series':[212,['Give every guest a place in the conversation.','Faites entendre chaque voix.'],[
    ['Send one question that could change a guest’s next decision.','Envoyez une question qui pourrait changer la décision d’un invité.'],
    ['Give everyone one minute to share an example.','Accordez une minute à chacun pour donner un exemple.'],
    ['Everyone agrees? Ask when this approach failed.','Tout le monde est d’accord ? Quand cette approche a-t-elle échoué ?'],
    ['Read back the next action. Who will send the notes?','Relisez la prochaine action. Qui enverra le compte rendu ?'],
  ]],
  'Trail journal':[210,['Four things to agree on before you lace up.','Quatre points à régler avant de partir.'],[
    ['How long does each person enjoy walking? Start with the shortest answer.','Combien de temps chacun aime-t-il marcher ? Retenez la durée la plus courte.'],
    ['Compare the climb, the ground and the time for breaks.','Comparez le dénivelé, le terrain et la durée des pauses.'],
    ['Send a map pin and a photo of the exact meeting spot.','Envoyez une photo du lieu précis et sa position sur la carte.'],
    ['Share the route and return time. Ask everyone to confirm.','Partagez le trajet et l’heure de retour. Demandez une confirmation.'],
  ]],
  'Design practice':[206,['What to bring to your first meeting.','Que préparer avant le premier rendez-vous ?'],[
    ['Who enters the room first? Where does the queue form?','Qui entre en premier ? Où se forme la file ?'],
    ['Sketch the doors. Add arrows for the paths people take.','Dessinez les portes. Indiquez les trajets avec des flèches.'],
    ['“Six people can read while others reach the shelves.”','« Six personnes peuvent lire sans gêner l’accès aux livres. »'],
    ['Put your sketch, priority, budget and date together.','Réunissez le croquis, la priorité, le budget et la date.'],
  ]],
  'Sunday fellowship':[207,['See the space through a first-time visitor’s eyes.','Découvrez les lieux avec le regard d’un visiteur.'],[
    ['Walk in from the street. Where might someone hesitate?','Entrez depuis la rue. Où risque-t-on d’hésiter ?'],
    ['Would they like company or a moment alone?','Un peu de compagnie ou un moment de calme ?'],
    ['“You like singing. Would you like to meet the choir?”','« Vous aimez chanter. Souhaitez-vous rencontrer la chorale ? »'],
    ['Offer one invitation. Let your guest decide how to stay in touch.','Proposez une rencontre. Laissez votre invité choisir comment garder le contact.'],
  ]],
}

const symbols:Record<string,[number,number,number,number]>={
  'Campus life':[115,65,113,116], 'Field report':[118,79,71,74],
  'Product pulse':[113,88,86,114], 'Business briefing':[85,120,88,87],
  'Hotel essentials':[67,103,104,102], 'Studio collection':[87,98,75,76],
  'Field to table':[73,99,129,130], 'The ritual':[87,70,76,72],
  'Inside the studio':[116,82,81,74], 'Learning together':[114,116,113,67],
  'Open house':[108,106,64,116], 'Summit series':[87,92,113,91],
  'Trail journal':[120,119,130,118], 'Design practice':[106,107,134,87],
  'Sunday fellowship':[96,73,113,80],
}

export function slideCopy(name:string,i:number,lang:0|1){
  const [scene,lead,steps,heads]=series[name]
  const guide=guides[name]
  const step=guide.steps[i-1]
  const title=heads?.[i][lang] ?? (i ? step[2*lang] : guide.title[lang].replaceAll('\n',' '))
  const body=i ? steps[i-1][lang] : lead[lang]
  const detail=i && !heads ? step[2*lang+1] : body
  const caption=[title,detail,i===3 && !heads ? guide.example[lang] : ''].filter(Boolean).join('\n\n')
  return {title,body,alt:title+' — '+body,caption,scene,icon:i?symbols[name][i-1]:guide.icon}
}
