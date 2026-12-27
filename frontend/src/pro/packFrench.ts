// Copy for the built-in examples only. The keys are the existing catalogue IDs.
// Keep numbers, imprints and the underlying illustrations shared between languages.
type PackCopy = {
  title: string
  copy: string[]
  guide: string
  steps: [string, string][]
}
export const packFrench: Record<string, PackCopy> = {
  'Hotel essentials': {
    title: 'Un week-end au ralenti.',
    copy: ['Des suites face à la baie', 'Petit déjeuner dans la cour', 'Sous les palmiers', 'Réservez votre séjour'],
    guide: 'À votre arrivée',
    steps: [
      ['Vérifiez vos dates', 'Consultez le courriel de confirmation.'],
      ['Préparez vos papiers', 'Gardez votre pièce d’identité à portée de main.'],
      ['Passez à la réception', 'Nous vous accueillons dès 15 h.'],
      ['Récupérez votre clé', 'Nous vous accompagnons à votre suite.'],
    ],
  },
  'Studio collection': {
    title: 'Votre fauteuil préféré.',
    copy: ['Un coin pour lire', 'Choisissez la finition', 'Installez-vous'],
    guide: 'Choisir son fauteuil',
    steps: [
      ['Mesurez l’espace', 'Prévoyez de la place pour circuler.'],
      ['Vérifiez la hauteur', 'Comparez l’assise à la hauteur du bureau.'],
      ['Choisissez le tissu', 'Demandez des échantillons à essayer chez vous.'],
      ['Fixez la livraison', 'Choisissez le jour qui vous convient.'],
    ],
  },
  'Campus life': {
    title: 'À vous de jouer.',
    copy: ['Rencontrez les professeurs', 'Visitez le campus', 'Choisissez vos matières', 'Venez aux portes ouvertes'],
    guide: 'Déposer sa candidature',
    steps: [
      ['Choisissez un cursus', 'Consultez les programmes et les conditions d’accès.'],
      ['Préparez votre dossier', 'Joignez vos derniers bulletins.'],
      ['Visitez le campus', 'Prenez rendez-vous avec notre équipe.'],
      ['Postulez en ligne', 'Envoyez votre dossier avant la date limite.'],
    ],
  },
  'Field to table': {
    title: 'Au fil des saisons.',
    copy: ['En direct du port', 'Produits locaux de saison', 'Dînez avec nous'],
    guide: 'Réserver une table',
    steps: [
      ['Choisissez la date', 'Précisez le service du midi ou du soir.'],
      ['Indiquez vos besoins', 'Précisez le nombre de convives et les allergies.'],
      ['Confirmez la réservation', 'Retrouvez les détails dans votre messagerie.'],
    ],
  },
  'The ritual': {
    title: 'Tout en douceur.',
    copy: ['Le rituel du matin', 'Au cœur de la formule', 'Découvrez la collection'],
    guide: 'Recharger son flacon',
    steps: [
      ['Rapportez votre flacon', 'Déposez-le vide dans l’une de nos boutiques.'],
      ['Choisissez une recharge', 'Découvrez les parfums de la collection.'],
      ['Laissez-nous faire', 'Notre équipe prépare votre flacon.'],
    ],
  },
  'Inside the studio': {
    title: 'Façonné à la main.',
    copy: ['Une boule d’argile', 'Le tour se met en marche', 'Modelez votre pièce', 'Rejoignez le prochain atelier'],
    guide: 'Votre premier atelier',
    steps: [
      ['Réservez votre place', 'Choisissez une date.'],
      ['Habillez-vous à l’aise', 'Prévoyez une tenue confortable.'],
      ['Apprenez les gestes', 'Observez chaque étape de la démonstration.'],
      ['Récupérez votre pièce', 'Nous vous préviendrons après la cuisson.'],
    ],
  },
  'Field report': {
    title: 'Un an sur le terrain.',
    copy: ['Les débuts du projet', 'Paroles d’habitants', 'La suite du projet'],
    guide: 'Monter un projet local',
    steps: [
      ['Écouter', 'Recueillez les priorités des partenaires locaux.'],
      ['Préparer un plan', 'Précisez les rôles et fixez des dates réalistes.'],
      ['Recueillir les avis', 'Faites le point ensemble sur les résultats.'],
    ],
  },
  'Learning together': {
    title: 'Du neuf en classe ?',
    copy: ['Observez un cours', 'Interrogez un collègue', 'Essayez une autre approche', 'Faites le point'],
    guide: 'Observer un cours',
    steps: [
      ['Ciblez une question', 'Choisissez un seul point à observer.'],
      ['Regardez et écoutez', 'Notez des exemples concrets d’apprentissage.'],
      ['Échangez vos observations', 'Comparez ce que chacun a remarqué.'],
      ['Prévoyez la suite', 'Choisissez une idée à tester la semaine prochaine.'],
    ],
  },
  'Open house': {
    title: 'Entrons voir.',
    copy: ['Entrez dans la cour', 'Découvrez le séjour', 'Visitez le quartier'],
    guide: 'Préparer sa visite',
    steps: [
      ['Choisissez un bien', 'Enregistrez les annonces qui vous plaisent.'],
      ['Demandez une visite', 'Communiquez-nous vos disponibilités.'],
      ['Retrouvez votre agent', 'Confirmez l’adresse et le lieu de rendez-vous.'],
    ],
  },
  'Summit series': {
    title: 'À vous la parole.',
    copy: ['Écoutez le discours d’ouverture', 'Participez à une table ronde', 'Réservez votre place'],
    guide: 'Animer une table ronde',
    steps: [
      ['Posez une question', 'Choisissez un sujet qui invite au débat.'],
      ['Variez les points de vue', 'Invitez des personnes d’avis différents.'],
      ['Ouvrez le débat', 'Donnez à chacun le temps de répondre.'],
      ['Partagez les notes', 'Envoyez un bref résumé aux participants.'],
    ],
  },
  'Trail journal': {
    title: 'Au-delà des crêtes.',
    copy: ['Dans la vallée dès l’aube', 'Une pause pique-nique', 'Retour au fil de l’eau', 'Participez à la prochaine sortie'],
    guide: 'Préparer sa randonnée',
    steps: [
      ['Comparez les sentiers', 'Vérifiez le terrain, la distance et la durée.'],
      ['Choisissez un départ', 'Notez le lieu de rendez-vous et l’heure de retour.'],
      ['Présentez votre groupe', 'Échangez avec votre guide avant le départ.'],
      ['Préparez votre sac', 'Consultez la météo et la liste du matériel.'],
    ],
  },
  'Design practice': {
    title: 'Un lieu de rencontre.',
    copy: ['La lumière de la cour', 'Un espace pour échanger', 'Finitions en chêne', 'Prenez rendez-vous'],
    guide: 'Du projet au chantier',
    steps: [
      ['Définissez vos besoins', 'Précisez vos priorités, le budget et les délais.'],
      ['Étudiez le site', 'Observez la lumière et les déplacements.'],
      ['Examinez le projet', 'Comparez les plans, les matériaux et les finitions.'],
      ['Validez les détails', 'Approuvez les plans avant le début des travaux.'],
    ],
  },
  'Product pulse': {
    title: 'La semaine en chiffres.',
    copy: ['Suivez les utilisateurs actifs', 'Repérez les nouveaux comptes', 'Comparez les appareils', 'Créez votre premier rapport'],
    guide: 'Créer un tableau de bord',
    steps: [
      ['Choisissez un projet', 'Ouvrez l’espace de travail à analyser.'],
      ['Ajoutez un indicateur', 'Suivez les inscriptions ou les sessions.'],
      ['Définissez la période', 'Comparez les deux dernières semaines.'],
      ['Partagez vos résultats', 'Invitez votre équipe à consulter le rapport.'],
    ],
  },
  'Sunday fellowship': {
    title: 'Une place pour vous.',
    copy: ['Célébrons ensemble', 'Prions en groupe', 'Partageons le repas'],
    guide: 'Votre premier dimanche',
    steps: [
      ['Faites connaissance', 'Passez à la table d’accueil à l’entrée.'],
      ['Participez au culte', 'Prenez un recueil de chants en entrant.'],
      ['Restez pour le repas', 'Retrouvez vos voisins dans la grande salle.'],
    ],
  },
  'Business briefing': {
    title: 'Le prochain trimestre.',
    copy: ['Bilan des résultats', 'Une seule priorité', 'Les prochaines étapes'],
    guide: 'Faire le point en équipe',
    steps: [
      ['Réunir les faits', 'Partagez un résultat par équipe.'],
      ['Fixer les priorités', 'Choisissez le but qui aura le plus d’effet.'],
      ['Répartir le travail', 'Désignez un responsable et fixez une date.'],
    ],
  },
}
