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
